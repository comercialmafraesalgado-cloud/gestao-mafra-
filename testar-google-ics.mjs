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

// ----- casos da revisão: vários dias, mensal, recorrência remanejada, duração -----
const ICS2 = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:m1@google.com
SUMMARY:Obra (vários dias)
DTSTART;VALUE=DATE:20261201
DTEND;VALUE=DATE:20261204
END:VEVENT
BEGIN:VEVENT
UID:m2@google.com
SUMMARY:Mensal dia 31
DTSTART;TZID=America/Sao_Paulo:20260131T100000
DTEND;TZID=America/Sao_Paulo:20260131T110000
RRULE:FREQ=MONTHLY
END:VEVENT
BEGIN:VEVENT
UID:m3@google.com
SUMMARY:Segunda terca do mes
DTSTART;TZID=America/Sao_Paulo:20260113T140000
DTEND;TZID=America/Sao_Paulo:20260113T150000
RRULE:FREQ=MONTHLY;BYDAY=2TU
END:VEVENT
BEGIN:VEVENT
UID:dur@google.com
SUMMARY:Com duracao
DTSTART;TZID=America/Sao_Paulo:20260115T090000
DURATION:PT2H
END:VEVENT
BEGIN:VEVENT
UID:rc@google.com
SUMMARY:Reuniao semanal
DTSTART;TZID=America/Sao_Paulo:20260105T090000
DTEND;TZID=America/Sao_Paulo:20260105T100000
RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=3
END:VEVENT
BEGIN:VEVENT
UID:rc@google.com
SUMMARY:Reuniao semanal (remarcada)
RECURRENCE-ID;TZID=America/Sao_Paulo:20260112T090000
DTSTART;TZID=America/Sao_Paulo:20260113T140000
DTEND;TZID=America/Sao_Paulo:20260113T150000
END:VEVENT
END:VCALENDAR`;

const e2 = parseICS(ICS2, { fromYMD: "2026-01-01", toYMD: "2026-12-31" });

const obra = e2.filter(e => e.title === "Obra (vários dias)");
t("multi-dia all-day: 3 dias (01,02,03; DTEND é exclusivo)", obra.map(x => x.date).join(",") === "2026-12-01,2026-12-02,2026-12-03" && obra.every(x => x.allDay));

const m31 = e2.filter(e => e.title === "Mensal dia 31");
t("mensal dia 31: pula meses sem dia 31 (7 ocorrências)", m31.length === 7);
t("mensal dia 31: nunca cai em fev/abr/jun/set/nov", !m31.some(e => /-(02|04|06|09|11)-/.test(e.date)) && m31.some(e => e.date === "2026-01-31") && m31.some(e => e.date === "2026-03-31"));

const m2t = e2.filter(e => e.title === "Segunda terca do mes");
t("mensal BYDAY ordinal (2ª terça): degrada para só a 1ª (não inventa data)", m2t.length === 1 && m2t[0].date === "2026-01-13");

const dur = e2.find(e => e.title === "Com duracao");
t("DURATION PT2H sem DTEND: 09:00→11:00", !!dur && dur.start === "09:00" && dur.end === "11:00");

const mas = e2.filter(e => e.title === "Reuniao semanal");
const ovr = e2.filter(e => e.title === "Reuniao semanal (remarcada)");
t("RECURRENCE-ID: mestre pula a data remanejada (05 e 19, não 12)", mas.map(x => x.date).sort().join(",") === "2026-01-05,2026-01-19");
t("RECURRENCE-ID: a ocorrência remarcada aparece 1x no novo dia (13)", ovr.length === 1 && ovr[0].date === "2026-01-13");

if (fails) { console.error(`\n❌ ${fails} falha(s) no leitor de iCal`); process.exit(1); }
console.log("\n✅ Leitor de iCal (Google Agenda): tudo passou.");
