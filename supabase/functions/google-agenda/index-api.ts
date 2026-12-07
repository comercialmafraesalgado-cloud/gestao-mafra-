// Supabase Edge Function: google-agenda (VERSÃO API — cores por pessoa)
// ----------------------------------------------------------------------------
// Lê as agendas do Google pela API oficial (conta de serviço / service account),
// janela de -31 a +180 dias, e grava na chave "mafra:google:eventos" da tabela
// "dados". É SOMENTE LEITURA do lado do Google (escopo calendar.readonly).
//
// Diferença para a versão iCal: aqui cada evento traz a COR DA ETIQUETA que você
// pintou no Google (colorId 1..11 → cor real). Evento sem cor própria usa a cor
// padrão da agenda (campo "cor" em GOOGLE_CALENDARS).
//
// O app NÃO chama esta função nem conhece a chave do service account: ele só lê
// a chave "mafra:google:eventos". Rode de tempos em tempos (Supabase → Cron, ~15 min).
//
// CONFIGURAÇÃO (Supabase → Edge Functions → Secrets):
//   GOOGLE_SERVICE_ACCOUNT = o conteúdo INTEIRO do arquivo .json da conta de serviço
//     (tem client_email, private_key, token_uri...). Cole o JSON inteiro.
//   GOOGLE_CALENDARS = lista JSON das agendas a ler, ex.:
//     [{"id":"comercial.mafraesalgado@gmail.com","nome":"Mafra","cor":"#2B50C8"},
//      {"id":"abc123@group.calendar.google.com","nome":"Equipe","cor":"#0B8043"}]
//     ("id" é o "ID da agenda" que aparece em Configurações da agenda no Google;
//      "cor" é só a cor de reserva para eventos SEM etiqueta própria.)
//   SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem no ambiente da função.
//
// SEGURANÇA: nunca devolve o erro cru (não vaza chave/segredo); NUNCA zera a
// agenda (se uma agenda falhar, mantém o último bom dela); throttle de 5 min
// (salvo ?force=1). Publique com verify_jwt ATIVO.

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

// ---- base64url ----
function b64urlBytes(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlStr(s: string): string {
  return b64urlBytes(new TextEncoder().encode(s));
}

// ---- importa a chave privada RSA (PEM PKCS8) ----
async function importarChave(pem: string): Promise<CryptoKey> {
  const corpo = String(pem)
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\\n/g, "")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(corpo), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    der.buffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

// ---- pega o token de acesso OAuth via JWT do service account ----
async function pegarToken(sa: any): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  const aud = sa.token_uri || "https://oauth2.googleapis.com/token";
  const cabecalho = { alg: "RS256", typ: "JWT" };
  const corpo = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/calendar.readonly",
    aud,
    iat: agora,
    exp: agora + 3600,
  };
  const base = b64urlStr(JSON.stringify(cabecalho)) + "." + b64urlStr(JSON.stringify(corpo));
  const chave = await importarChave(sa.private_key);
  const assinatura = await crypto.subtle.sign({ name: "RSASSA-PKCS1-v1_5" }, chave, new TextEncoder().encode(base));
  const jwt = base + "." + b64urlBytes(new Uint8Array(assinatura));

  const r = await fetch(aud, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const d = await r.json().catch(() => ({} as any));
  if (!r.ok || !d.access_token) {
    console.error("falha ao autenticar no Google:", r.status, d && (d.error_description || d.error));
    throw new Error("auth");
  }
  return d.access_token as string;
}

// ---- data/hora da API → data (YMD) e hora (HH:MM) em São Paulo ----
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
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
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

    const saRaw = Deno.env.get("GOOGLE_SERVICE_ACCOUNT");
    const calRaw = Deno.env.get("GOOGLE_CALENDARS");
    if (!saRaw) return json({ error: "configure GOOGLE_SERVICE_ACCOUNT (o JSON da conta de serviço)" }, 400);
    if (!calRaw) return json({ error: "configure GOOGLE_CALENDARS (lista de agendas)" }, 400);

    let sa: any, cals: any;
    try { sa = JSON.parse(saRaw); } catch { return json({ error: "GOOGLE_SERVICE_ACCOUNT inválida (precisa ser o JSON inteiro)" }, 400); }
    try { cals = JSON.parse(calRaw); } catch { return json({ error: "GOOGLE_CALENDARS inválida (precisa ser uma lista JSON)" }, 400); }
    if (!sa || !sa.client_email || !sa.private_key) return json({ error: "GOOGLE_SERVICE_ACCOUNT sem client_email/private_key" }, 400);
    if (!Array.isArray(cals) || !cals.length) return json({ error: "GOOGLE_CALENDARS deve ser uma lista com ao menos 1 agenda" }, 400);

    const cfg = cals.map((c: any) => ({ id: String(c?.id || "").trim(), nome: sanitNome(c?.nome), cor: corOk(c?.cor) })).filter((c) => c.id);
    if (!cfg.length) return json({ error: "nenhuma agenda com 'id' válido em GOOGLE_CALENDARS" }, 400);

    const force = new URL(req.url).searchParams.get("force") === "1";
    const atual = await lerAtual(SB_URL, SB_KEY);
    if (!force && atual?.atualizadoEm && (Date.now() - atual.atualizadoEm) < THROTTLE_MS) {
      return json({ ok: true, skipped: "atualizado há pouco", total: (atual.eventos || []).length });
    }

    // eventos anteriores por agenda (para manter o último bom se uma falhar)
    const prevByFonte: Record<string, any[]> = {};
    if (atual && Array.isArray(atual.eventos)) {
      for (const e of atual.eventos) { const f = sanitNome(e?.fonte); (prevByFonte[f] = prevByFonte[f] || []).push(e); }
    }

    let token: string;
    try { token = await pegarToken(sa); }
    catch { return json({ error: "não consegui autenticar no Google (confira a chave da conta de serviço)" }, 502); }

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
          // dia inteiro — end.date é EXCLUSIVO (pode abranger vários dias)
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

    // nunca zera tudo por engano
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
    console.error("erro na função google-agenda (API):", (e as Error)?.message);
    return json({ error: "erro interno" }, 500);
  }
});
