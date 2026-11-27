// Supabase Edge Function: google-agenda
// ----------------------------------------------------------------------------
// Lê o LINK SECRETO iCal do Google Agenda (variável de ambiente GOOGLE_ICS_URL),
// extrai os eventos (janela de -31 a +120 dias) e grava na chave
// "mafra:google:eventos" da tabela "dados". É SOMENTE LEITURA do lado do Google.
//
// O app NÃO chama esta função nem conhece o link secreto: ele só lê a chave.
// Rode de tempos em tempos (ex.: a cada 15 min) por um agendamento (Supabase → Cron).
//
// SEGURANÇA (reforços da revisão):
//  • Nunca devolve o erro cru (a mensagem de rede do Deno traz a URL secreta) — loga no
//    servidor e responde genérico.
//  • Só sobrescreve a chave com um iCal COMPLETO (precisa de END:VCALENDAR). Nunca ZERA a
//    agenda: se vier vazio mas já havia eventos guardados, mantém os anteriores.
//  • Throttle: se foi atualizado há menos de 5 min, não refaz (a não ser com ?force=1).
//  • Publique com verify_jwt ATIVO (só quem tem a chave do projeto chama) ou proteja o agendamento.
//
// Variáveis (Supabase → Edge Functions → Secrets): GOOGLE_ICS_URL.
// (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem no ambiente da função.)
import { parseICS } from "./ics.mjs";

const CHAVE = "mafra:google:eventos";
const CORS: Record<string,string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
function ymd(d: Date): string { return d.toISOString().slice(0, 10); }

async function lerAtual(sbUrl: string, sbKey: string): Promise<{ atualizadoEm?: number; eventos?: unknown[] } | null> {
  try {
    const r = await fetch(`${sbUrl}/rest/v1/dados?chave=eq.${encodeURIComponent(CHAVE)}&select=valor`, {
      headers: { "apikey": sbKey, "Authorization": `Bearer ${sbKey}` },
    });
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows) || !rows.length || !rows[0]?.valor) return null;
    return JSON.parse(rows[0].valor);
  } catch { return null; }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const ICS = Deno.env.get("GOOGLE_ICS_URL");
    const SB_URL = Deno.env.get("SUPABASE_URL");
    const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!ICS) return json({ error: "GOOGLE_ICS_URL não configurada" }, 400);
    if (!/^https:\/\//i.test(ICS) || !/calendar\.google\.com/i.test(ICS)) {
      return json({ error: "GOOGLE_ICS_URL deve ser o link iCal do Google (https://calendar.google.com/…/basic.ics)" }, 400);
    }
    if (!SB_URL || !SB_KEY) return json({ error: "ambiente do Supabase incompleto" }, 500);

    const force = new URL(req.url).searchParams.get("force") === "1";
    const atual = await lerAtual(SB_URL, SB_KEY);

    // throttle: evita refetch/regravação em rajada
    if (!force && atual?.atualizadoEm && (Date.now() - atual.atualizadoEm) < 5 * 60 * 1000) {
      return json({ ok: true, skipped: "atualizado há pouco", total: (atual.eventos || []).length });
    }

    const now = new Date();
    const from = new Date(now); from.setUTCDate(from.getUTCDate() - 31);
    const to = new Date(now); to.setUTCDate(to.getUTCDate() + 120);

    let text: string;
    try {
      const r = await fetch(ICS, { headers: { "User-Agent": "gestao-mafra/1.0" } });
      if (!r.ok) return json({ error: "falha ao baixar o iCal", status: r.status }, 502); // sem URL
      text = await r.text();
    } catch (e) {
      console.error("fetch iCal falhou:", (e as Error)?.message); // fica só no log do servidor
      return json({ error: "não consegui baixar o iCal" }, 502);
    }
    // só aceita um iCal COMPLETO (protege contra resposta truncada)
    if (!/BEGIN:VCALENDAR/.test(text) || !/END:VCALENDAR/.test(text)) {
      return json({ error: "iCal incompleto ou inválido (não sobrescrevi nada)" }, 502);
    }

    const eventos = parseICS(text, { fromYMD: ymd(from), toYMD: ymd(to) });

    // NUNCA zera a agenda por engano: se veio vazio mas já havia eventos, mantém os anteriores
    if (eventos.length === 0 && Array.isArray(atual?.eventos) && atual!.eventos!.length > 0) {
      return json({ ok: true, skipped: "iCal vazio — mantidos os eventos anteriores", total: atual!.eventos!.length });
    }

    const valor = JSON.stringify({ atualizadoEm: Date.now(), eventos, erro: null });
    const up = await fetch(`${SB_URL}/rest/v1/dados?on_conflict=chave`, {
      method: "POST",
      headers: {
        "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`,
        "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({ chave: CHAVE, valor, atualizado_em: new Date().toISOString() }),
    });
    if (!up.ok) {
      console.error("upsert falhou:", up.status, (await up.text()).slice(0, 300)); // detalhe só no log
      return json({ error: "falha ao gravar no banco", status: up.status }, 502);
    }

    return json({ ok: true, total: eventos.length, janela: { de: ymd(from), ate: ymd(to) } });
  } catch (e) {
    console.error("erro na função google-agenda:", (e as Error)?.message); // genérico para o chamador
    return json({ error: "erro interno" }, 500);
  }
});
