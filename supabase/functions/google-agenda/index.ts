// Supabase Edge Function: google-agenda
// ----------------------------------------------------------------------------
// Lê UMA ou VÁRIAS agendas do Google (links secretos iCal), extrai os eventos
// (janela de -31 a +120 dias) e grava na chave "mafra:google:eventos" da tabela
// "dados". Cada agenda tem seu NOME e sua COR. É SOMENTE LEITURA do lado do Google.
//
// O app NÃO chama esta função nem conhece os links secretos: ele só lê a chave.
// Rode de tempos em tempos (ex.: a cada 15 min) por um agendamento (Supabase → Cron).
//
// CONFIGURAÇÃO (Supabase → Edge Functions → Secrets):
//   GOOGLE_ICS_CONFIG = lista JSON de agendas, ex.:
//     [{"url":"https://calendar.google.com/.../private-XXXX/basic.ics","nome":"Contato","cor":"#4285F4"},
//      {"url":"https://calendar.google.com/.../private-YYYY/basic.ics","nome":"Pessoal","cor":"#E8710A"}]
//   (compat: se só houver GOOGLE_ICS_URL, vira uma agenda única chamada "Google".)
//   SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem no ambiente da função.
//
// SEGURANÇA (reforços da revisão): nunca devolve o erro cru (vazaria o link secreto);
// só grava com iCal COMPLETO (END:VCALENDAR); NUNCA zera a agenda (se uma agenda falhar,
// mantém o último bom dela); throttle de 5 min (salvo ?force=1). Publique com verify_jwt ATIVO.
import { parseICS } from "./ics.mjs";

const CHAVE = "mafra:google:eventos";
const PALETA = ["#4285F4","#E8710A","#0B8043","#8E24AA","#D81B60","#00838F","#5B6B8C","#B9791A"];
const CORS: Record<string,string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
function ymd(d: Date): string { return d.toISOString().slice(0, 10); }
function sanitNome(s: unknown): string { return String(s == null ? "" : s).replace(/[<>'"\\]/g, "").slice(0, 40) || "Google"; }
function corOk(c: unknown, i: number): string { return /^#[0-9A-Fa-f]{3,8}$/.test(String(c)) ? String(c) : PALETA[i % PALETA.length]; }

async function lerAtual(sbUrl: string, sbKey: string): Promise<{ atualizadoEm?: number; eventos?: any[] } | null> {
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
    const SB_URL = Deno.env.get("SUPABASE_URL");
    const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!SB_URL || !SB_KEY) return json({ error: "ambiente do Supabase incompleto" }, 500);

    // configuração das agendas
    let cfg: Array<{ url: string; nome: string; cor: string }> = [];
    const rawCfg = Deno.env.get("GOOGLE_ICS_CONFIG");
    if (rawCfg) {
      let arr: unknown;
      try { arr = JSON.parse(rawCfg); } catch { return json({ error: "GOOGLE_ICS_CONFIG inválido (precisa ser uma lista JSON)" }, 400); }
      if (Array.isArray(arr)) cfg = arr.map((c: any, i: number) => ({ url: String(c?.url || ""), nome: sanitNome(c?.nome || `Google ${i + 1}`), cor: corOk(c?.cor, i) }));
    }
    const single = Deno.env.get("GOOGLE_ICS_URL");
    if (!cfg.length && single) cfg = [{ url: single, nome: "Google", cor: PALETA[0] }];
    cfg = cfg.filter((c) => c.url);
    if (!cfg.length) return json({ error: "configure GOOGLE_ICS_CONFIG (lista de agendas) ou GOOGLE_ICS_URL" }, 400);
    for (const c of cfg) {
      if (!/^https:\/\//i.test(c.url) || !/calendar\.google\.com/i.test(c.url)) {
        return json({ error: `link iCal inválido na agenda "${c.nome}" (precisa ser https://calendar.google.com/…/basic.ics)` }, 400);
      }
    }

    const force = new URL(req.url).searchParams.get("force") === "1";
    const atual = await lerAtual(SB_URL, SB_KEY);
    if (!force && atual?.atualizadoEm && (Date.now() - atual.atualizadoEm) < 5 * 60 * 1000) {
      return json({ ok: true, skipped: "atualizado há pouco", total: (atual.eventos || []).length });
    }

    // eventos anteriores agrupados por agenda (para manter o último bom se uma falhar)
    const prevByFonte: Record<string, any[]> = {};
    if (atual && Array.isArray(atual.eventos)) for (const e of atual.eventos) { const f = sanitNome(e?.fonte); (prevByFonte[f] = prevByFonte[f] || []).push(e); }

    const now = new Date();
    const from = new Date(now); from.setUTCDate(from.getUTCDate() - 31);
    const to = new Date(now); to.setUTCDate(to.getUTCDate() + 120);

    let eventos: any[] = [];
    const status: Record<string, string> = {};
    for (const c of cfg) {
      let text: string | null = null;
      try { const r = await fetch(c.url, { headers: { "User-Agent": "gestao-mafra/1.0" } }); if (r.ok) text = await r.text(); else console.error("iCal status", c.nome, r.status); }
      catch (e) { console.error("iCal fetch falhou:", c.nome, (e as Error)?.message); }

      if (text && /BEGIN:VCALENDAR/.test(text) && /END:VCALENDAR/.test(text)) {
        const evs = parseICS(text, { fromYMD: ymd(from), toYMD: ymd(to) }).map((ev) => ({ ...ev, fonte: c.nome, cor: c.cor }));
        eventos = eventos.concat(evs);
        status[c.nome] = `ok:${evs.length}`;
      } else {
        // mantém o último bom dessa agenda (nunca apaga por falha transitória)
        const prev = (prevByFonte[c.nome] || []).map((e) => ({ ...e, cor: c.cor }));
        eventos = eventos.concat(prev);
        status[c.nome] = `mantido:${prev.length}`;
      }
    }

    // nunca zera tudo por engano
    if (eventos.length === 0 && Array.isArray(atual?.eventos) && atual!.eventos!.length > 0) {
      return json({ ok: true, skipped: "sem eventos novos — mantidos os anteriores", total: atual!.eventos!.length });
    }

    const fontes = cfg.map((c) => ({ nome: c.nome, cor: c.cor }));
    const valor = JSON.stringify({ atualizadoEm: Date.now(), eventos, fontes, erro: null });
    const up = await fetch(`${SB_URL}/rest/v1/dados?on_conflict=chave`, {
      method: "POST",
      headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ chave: CHAVE, valor, atualizado_em: new Date().toISOString() }),
    });
    if (!up.ok) { console.error("upsert falhou:", up.status, (await up.text()).slice(0, 300)); return json({ error: "falha ao gravar no banco", status: up.status }, 502); }

    return json({ ok: true, total: eventos.length, agendas: status, janela: { de: ymd(from), ate: ymd(to) } });
  } catch (e) {
    console.error("erro na função google-agenda:", (e as Error)?.message);
    return json({ error: "erro interno" }, 500);
  }
});
