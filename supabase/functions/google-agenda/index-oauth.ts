// Supabase Edge Function: google-agenda (VERSÃO OAuth — lê como a própria Mafra)
// ----------------------------------------------------------------------------
// Lê as agendas do Google AUTORIZADO pela conta da Mafra (refresh token). Assim
// o Google devolve as CORES que ELA vê (cor pessoal de cada evento), que uma
// conta de serviço não enxerga. Descobre TODAS as agendas visíveis dela sozinho.
// SOMENTE LEITURA (escopo calendar.readonly). Janela -31 a +180 dias.
// Grava na chave "mafra:google:eventos" (mesmo formato de sempre).
//
// Secrets (Supabase → Edge Functions → Secrets):
//   GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (já existem no ambiente)
//   (opcional) GOOGLE_CALENDARS_EXCLUDE = nomes separados por vírgula a ignorar,
//              ex.: "Feriados no Brasil,Aniversários"
//
// SEGURANÇA: erro nunca devolvido cru; nunca zera a agenda (mantém o último bom
// por agenda se uma falhar); throttle de 5 min (salvo ?force=1). verify_jwt ATIVO.

const CHAVE = "mafra:google:eventos";
const TZ = "America/Sao_Paulo";
const THROTTLE_MS = 5 * 60 * 1000;
const COR_PADRAO = "#4285F4";

// Paleta de cores de EVENTO do Google (colorId 1..11 → hex)
const CORES_EVENTO: Record<string, string> = {
  "1": "#7986CB", "2": "#33B679", "3": "#8E24AA", "4": "#E67C73", "5": "#F6BF26",
  "6": "#F4511E", "7": "#039BE5", "8": "#616161", "9": "#3F51B5", "10": "#0B8043", "11": "#D50000",
};

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
function sanitNome(s: unknown): string {
  return String(s == null ? "" : s).replace(/[<>'"\\]/g, "").slice(0, 40) || "Google";
}
function sanitTitulo(s: unknown): string {
  const t = String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, 200);
  return t || "(sem título)";
}
function corOk(c: unknown): string {
  return /^#[0-9A-Fa-f]{3,8}$/.test(String(c)) ? String(c) : COR_PADRAO;
}
function idSeguro(s: string): string {
  return (String(s).replace(/[^A-Za-z0-9_@.\-]/g, "_").slice(0, 80)) || "g";
}
function parteSP(instante: Date): { date: string; hm: string } {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(instante)) p[x.type] = x.value;
  let h = p.hour; if (h === "24") h = "00";
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${h}:${p.minute}` };
}
function proximoDia(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate() + 0).padStart(2, "0")}`;
}

async function pegarToken(): Promise<string> {
  const id = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
  const secret = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");
  const refresh = Deno.env.get("GOOGLE_OAUTH_REFRESH_TOKEN");
  if (!id || !secret || !refresh) throw new Error("faltam os secrets OAuth");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: "refresh_token" }),
  });
  const d = await r.json().catch(() => ({} as any));
  if (!r.ok || !d.access_token) {
    console.error("falha ao renovar token:", r.status, d && (d.error_description || d.error));
    throw new Error("auth");
  }
  return d.access_token as string;
}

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

    const force = new URL(req.url).searchParams.get("force") === "1";
    const atual = await lerAtual(SB_URL, SB_KEY);
    if (!force && atual?.atualizadoEm && (Date.now() - atual.atualizadoEm) < THROTTLE_MS) {
      return json({ ok: true, skipped: "atualizado há pouco", total: (atual.eventos || []).length });
    }

    let token: string;
    try { token = await pegarToken(); }
    catch { return json({ error: "não consegui autenticar no Google (confira os dados de autorização)" }, 502); }

    // descobre as agendas visíveis da conta
    const clr = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=250", {
      headers: { "Authorization": `Bearer ${token}` },
    });
    if (!clr.ok) { console.error("calendarList erro", clr.status, (await clr.text().catch(() => "")).slice(0, 160)); return json({ error: "não consegui listar suas agendas" }, 502); }
    const cld = await clr.json();
    const excluir = (Deno.env.get("GOOGLE_CALENDARS_EXCLUDE") || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const cfg = (Array.isArray(cld.items) ? cld.items : [])
      .filter((c: any) => c && c.id && c.selected !== false)
      .map((c: any) => ({ id: String(c.id), nome: sanitNome(c.summaryOverride || c.summary), cor: corOk(c.backgroundColor) }))
      .filter((c: any) => excluir.indexOf(c.nome.toLowerCase()) < 0);
    if (!cfg.length) return json({ error: "nenhuma agenda visível encontrada" }, 404);

    const prevByFonte: Record<string, any[]> = {};
    if (atual && Array.isArray(atual.eventos)) {
      for (const e of atual.eventos) { const f = sanitNome(e?.fonte); (prevByFonte[f] = prevByFonte[f] || []).push(e); }
    }

    const now = Date.now();
    const timeMin = new Date(now - 31 * 86400000).toISOString();
    const timeMax = new Date(now + 180 * 86400000).toISOString();

    let eventos: any[] = [];
    const status: Record<string, string> = {};

    for (const c of cfg) {
      let items: any[] = [];
      let okFonte = true;
      try {
        let pageToken = "";
        for (let pagina = 0; pagina < 12; pagina++) {
          const u = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(c.id)}/events`
            + `?singleEvents=true&orderBy=startTime&maxResults=2500&showDeleted=false`
            + `&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`
            + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
          const r = await fetch(u, { headers: { "Authorization": `Bearer ${token}` } });
          if (!r.ok) {
            console.error("erro ao ler agenda", c.nome, r.status, (await r.text().catch(() => "")).slice(0, 160));
            okFonte = false; items = []; status[c.nome] = `erro:${r.status}`;
            break;
          }
          const d = await r.json();
          if (Array.isArray(d.items)) items = items.concat(d.items);
          pageToken = d.nextPageToken || "";
          if (!pageToken) break;
        }
      } catch (e) {
        console.error("falha ao ler agenda", c.nome, (e as Error)?.message);
        okFonte = false; items = []; status[c.nome] = "falha";
      }

      if (!okFonte) {
        const mantidos = (prevByFonte[c.nome] || []).map((e) => ({ ...e }));
        eventos = eventos.concat(mantidos);
        status[c.nome] = (status[c.nome] || "erro") + `:mantido:${mantidos.length}`;
        continue;
      }

      let n = 0;
      for (const ev of items) {
        if (!ev || ev.status === "cancelled") continue;
        const start = ev.start || {};
        const end = ev.end || {};
        const cor = (ev.colorId && CORES_EVENTO[ev.colorId]) ? CORES_EVENTO[ev.colorId] : c.cor;
        const titulo = sanitTitulo(ev.summary);
        const local = ev.location ? String(ev.location).replace(/\s+/g, " ").trim().slice(0, 200) : "";
        const base = String(ev.id || "ev") + "|" + c.nome;

        if (start.date) {
          const ini = start.date;
          const fim = (end.date && end.date > ini) ? end.date : proximoDia(ini);
          let dia = ini, guard = 0;
          while (dia < fim && guard < 90) {
            eventos.push({ id: idSeguro(base + "|" + dia), title: titulo, date: dia, start: "00:00", end: "", allDay: true, local, fonte: c.nome, cor });
            dia = proximoDia(dia); guard++; n++;
          }
        } else if (start.dateTime) {
          const sp = parteSP(new Date(start.dateTime));
          let hmFim = "";
          if (end.dateTime) { const spf = parteSP(new Date(end.dateTime)); hmFim = (spf.date === sp.date) ? spf.hm : "23:59"; }
          eventos.push({ id: idSeguro(base + "|" + sp.date + "|" + sp.hm), title: titulo, date: sp.date, start: sp.hm, end: hmFim, allDay: false, local, fonte: c.nome, cor });
          n++;
        }
      }
      status[c.nome] = `ok:${n}`;
    }

    if (eventos.length === 0 && Array.isArray(atual?.eventos) && atual!.eventos!.length > 0) {
      return json({ ok: true, skipped: "sem eventos novos — mantidos os anteriores", total: atual!.eventos!.length, agendas: status });
    }

    const fontes = cfg.map((c) => ({ nome: c.nome, cor: c.cor }));
    const valor = JSON.stringify({ atualizadoEm: Date.now(), eventos, fontes, erro: null });
    const up = await fetch(`${SB_URL}/rest/v1/dados?on_conflict=chave`, {
      method: "POST",
      headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ chave: CHAVE, valor, atualizado_em: new Date().toISOString() }),
    });
    if (!up.ok) { console.error("upsert falhou:", up.status, (await up.text()).slice(0, 300)); return json({ error: "falha ao gravar no banco", status: up.status }, 502); }

    return json({ ok: true, total: eventos.length, agendas: status, janela: { de: timeMin.slice(0, 10), ate: timeMax.slice(0, 10) } });
  } catch (e) {
    console.error("erro na função google-agenda (OAuth):", (e as Error)?.message);
    return json({ error: "erro interno" }, 500);
  }
});
