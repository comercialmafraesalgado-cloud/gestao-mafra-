// Testa o leitor de iCal (Google Agenda) — supabase/functions/google-agenda/ics.mjs
import { parseICS } from "./supabase/functions/google-agenda/ics.mjs";

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:a1@google.com
SUMMARY:Reunião UTC
DTSTART:20261127T170000Z
DTEND:20261127T180000Z
END:VEVENT
BEGIN:VEVENT
UID:a2@google.com
SUMMARY:Feriado dia todo
DTSTART;VALUE=DATE:20261128
DTEND;VALUE=DATE:20261129
END:VEVENT
BEGIN:VEVENT
UID:a3@google.com
SUMMARY:Reunião semanal
LOCATION:Sala 2
DTSTART;TZID=America/Sao_Paulo:20261123T090000
DTEND;TZID=America/Sao_Paulo:20261123T100000
RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261210T000000Z
EXDATE;TZID=America/Sao_Paulo:20261125T090000
END:VEVENT
BEGIN:VEVENT
UID:a4@google.com
SUMMARY:Cancelado
STATUS:CANCELLED
DTSTART:20261127T120000Z
END:VEVENT
END:VCALENDAR`;

let fails = 0;
const t = (n, c) => { if (!c) { console.error("FALHOU:", n); fails++; } else console.log("✓", n); };

const evs = parseICS(ICS, { fromYMD: "2026-11-01", toYMD: "2026-12-31" });

const utc = evs.find(e => e.title === "Reunião UTC");
t("UTC 17:00Z vira 14:00 em São Paulo", !!utc && utc.start === "14:00" && utc.end === "15:00" && utc.date === "2026-11-27");

const dia = evs.find(e => e.title === "Feriado dia todo");
t("evento VALUE=DATE é all-day", !!dia && dia.allDay === true && dia.date === "2026-11-28");

const sem = evs.filter(e => e.title === "Reunião semanal");
t("semanal MO,WE com UNTIL e EXDATE = 5 ocorrências", sem.length === 5);
t("semanal mantém horário 09:00–10:00", sem.length > 0 && sem.every(e => e.start === "09:00" && e.end === "10:00"));
t("semanal NÃO inclui a data do EXDATE (25/11)", !sem.some(e => e.date === "2026-11-25"));
t("semanal inclui 23/11 e 09/12", sem.some(e => e.date === "2026-11-23") && sem.some(e => e.date === "2026-12-09"));
t("semanal carrega o local", sem.length > 0 && sem.every(e => e.local === "Sala 2"));

t("evento CANCELLED é ignorado", !evs.some(e => e.title === "Cancelado"));
t("ids são únicos", new Set(evs.map(e => e.id)).size === evs.length);
t("ids são seguros para onclick", evs.every(e => /^[A-Za-z0-9_@.\-]+$/.test(e.id)));
t("fora da janela não entra", !parseICS(ICS, { fromYMD: "2027-01-01", toYMD: "2027-02-01" }).some(e => e.title === "Reunião UTC"));

if (fails) { console.error(`\n❌ ${fails} falha(s) no leitor de iCal`); process.exit(1); }
console.log("\n✅ Leitor de iCal (Google Agenda): tudo passou.");
