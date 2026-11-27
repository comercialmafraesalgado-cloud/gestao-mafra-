// Supabase Edge Function: google-agenda
// ----------------------------------------------------------------------------
// Lê o LINK SECRETO iCal do Google Agenda (variável de ambiente GOOGLE_ICS_URL),
// extrai os eventos (janela de -31 a +120 dias) e grava na chave
// "mafra:google:eventos" da tabela "dados". É SOMENTE LEITURA do lado do Google.
//
// O app NÃO chama esta função nem conhece o link secreto: ele só lê a chave.
// Rode esta função de tempos em tempos (ex.: a cada 15 min) por um agendamento
// (Supabase → Cron). Também pode ser chamada manualmente para testar.
//
// Variáveis necessárias (Supabase → Edge Functions → Secrets):
//   GOOGLE_ICS_URL               = o "Endereço secreto no formato iCal" da agenda
//   SUPABASE_URL                 = (já existe no ambiente da função)
//   SUPABASE_SERVICE_ROLE_KEY    = (já existe no ambiente da função)
import { parseICS } from "./ics.mjs";

const CORS: Record<string,string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
function ymd(d: Date): string { return d.toISOString().slice(0, 10); }

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const ICS = Deno.env.get("GOOGLE_ICS_URL");
    const SB_URL = Deno.env.get("SUPABASE_URL");
    const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!ICS) return json({ error: "GOOGLE_ICS_URL não configurada" }, 400);
    if (!/^https:\/\/[^ ]+\.ics($|\?)/i.test(ICS) && !/calendar\.google\.com/i.test(ICS)) {
      return json({ error: "GOOGLE_ICS_URL não parece um link iCal do Google (https…/basic.ics)" }, 400);
    }
    if (!SB_URL || !SB_KEY) return json({ error: "ambiente do Supabase incompleto" }, 500);

    const now = new Date();
    const from = new Date(now); from.setUTCDate(from.getUTCDate() - 31);
    const to = new Date(now); to.setUTCDate(to.getUTCDate() + 120);

    const r = await fetch(ICS, { headers: { "User-Agent": "gestao-mafra/1.0" } });
    if (!r.ok) return json({ error: "falha ao baixar o iCal", status: r.status }, 502);
    const text = await r.text();
    if (!/BEGIN:VCALENDAR/.test(text)) return json({ error: "o conteúdo não parece um iCal válido" }, 502);

    const eventos = parseICS(text, { fromYMD: ymd(from), toYMD: ymd(to) });
    const valor = JSON.stringify({ atualizadoEm: Date.now(), eventos, erro: null });

    // grava (upsert) na tabela dados, pela chave única "chave"
    const up = await fetch(`${SB_URL}/rest/v1/dados?on_conflict=chave`, {
      method: "POST",
      headers: {
        "apikey": SB_KEY,
        "Authorization": `Bearer ${SB_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({ chave: "mafra:google:eventos", valor, atualizado_em: new Date().toISOString() }),
    });
    if (!up.ok) {
      const t = await up.text();
      return json({ error: "falha ao gravar no banco", status: up.status, detalhe: t.slice(0, 300) }, 502);
    }

    return json({ ok: true, total: eventos.length, janela: { de: ymd(from), ate: ymd(to) } });
  } catch (e) {
    return json({ error: String((e && (e as Error).message) || e) }, 500);
  }
});
