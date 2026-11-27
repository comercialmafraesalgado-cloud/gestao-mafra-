// ics.mjs — leitor de iCalendar (.ics) do Google Agenda → eventos simples para a Gestão Mafra.
// Somente leitura. Devolve eventos já no "relógio de parede" de São Paulo (America/Sao_Paulo),
// dentro de uma janela de datas. Expande as repetições comuns (RRULE: diária/semanal/mensal/anual).
//
// Observações de escopo (v1):
//  • Horários em UTC (terminando em "Z") são convertidos para o horário de São Paulo.
//  • Horários com TZID (ex.: TZID=America/Sao_Paulo) ou "flutuantes" são tratados como horário local
//    de São Paulo — correto no caso normal de uma agenda brasileira.
//  • RRULE cobre FREQ=DAILY/WEEKLY/MONTHLY/YEARLY com INTERVAL/COUNT/UNTIL e BYDAY (semanal).
//    Regras incomuns caem para a 1ª ocorrência (sem quebrar). EXDATE é respeitado.

const TZ = "America/Sao_Paulo";
const WD = { SU:0, MO:1, TU:2, WE:3, TH:4, FR:5, SA:6 };

function pad(n){ return String(n).padStart(2,"0"); }
function ymdOf(dt){ return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth()+1)}-${pad(dt.getUTCDate())}`; }
function dateAtNoon(y,m,d){ return new Date(Date.UTC(y,m-1,d,12,0,0)); } // meio-dia UTC: evita viradas de dia

// desdobra linhas (RFC5545: continuação começa com espaço ou tab)
function unfold(text){ return String(text||"").replace(/\r\n/g,"\n").replace(/\n[ \t]/g,""); }

// "NAME;P1=a;P2=b:VALOR" → {name, params:{P1:"a",P2:"b"}, value}
function parseLine(line){
  const i = line.indexOf(":"); if(i<0) return null;
  const left = line.slice(0,i), value = line.slice(i+1);
  const parts = left.split(";");
  const name = parts.shift().toUpperCase();
  const params = {};
  for(const p of parts){ const j=p.indexOf("="); if(j>0) params[p.slice(0,j).toUpperCase()] = p.slice(j+1); }
  return { name, params, value };
}

// valor de data/hora iCal → componentes + flags
function parseDtValue(value, params){
  const isDateOnly = (params && /DATE/.test(params.VALUE||"")) || /^\d{8}$/.test(value);
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if(!m) return null;
  return {
    y:+m[1], mo:+m[2], d:+m[3],
    hh: m[4]!=null?+m[4]:0, mi: m[5]!=null?+m[5]:0,
    allDay: isDateOnly, utc: m[7]==="Z"
  };
}

// componentes → relógio de parede de São Paulo {date:"YYYY-MM-DD", hm:"HH:MM"}
function toSP(c){
  if(c.allDay) return { date:`${c.y}-${pad(c.mo)}-${pad(c.d)}`, hm:null };
  if(c.utc){
    const inst = new Date(Date.UTC(c.y, c.mo-1, c.d, c.hh, c.mi));
    const f = new Intl.DateTimeFormat("en-CA",{ timeZone:TZ, year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false });
    const p={}; for(const x of f.formatToParts(inst)) p[x.type]=x.value;
    let H=p.hour==="24"?"00":p.hour;
    return { date:`${p.year}-${p.month}-${p.day}`, hm:`${H}:${p.minute}` };
  }
  // flutuante ou TZID → trata como horário local de SP
  return { date:`${c.y}-${pad(c.mo)}-${pad(c.d)}`, hm:`${pad(c.hh)}:${pad(c.mi)}` };
}

function parseRRULE(value){
  const o={}; for(const kv of String(value).split(";")){ const [k,v]=kv.split("="); if(k) o[k.toUpperCase()]=v; }
  const r={ freq:(o.FREQ||"").toUpperCase(), interval:Math.max(1, parseInt(o.INTERVAL||"1",10)||1), count:o.COUNT?parseInt(o.COUNT,10):null, until:null, byday:[] };
  if(o.UNTIL){ const m=o.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/); if(m) r.until=`${m[1]}-${m[2]}-${m[3]}`; }
  if(o.BYDAY) r.byday=o.BYDAY.split(",").map(s=>s.replace(/^[+-]?\d+/,"")).map(s=>WD[s.toUpperCase()]).filter(n=>n!=null);
  return r;
}

// expande as datas de início (YYYY-MM-DD) dentro da janela [from,to]
function expandDates(baseDateStr, rrule, fromStr, toStr){
  const [by,bm,bd]=baseDateStr.split("-").map(Number);
  const start=dateAtNoon(by,bm,bd);
  const from=new Date(fromStr+"T00:00:00Z"), to=new Date(toStr+"T23:59:59Z");
  const out=[]; let guard=0, n=0;
  const within=(occ)=> occ>=from && occ<=to;
  const past=(occ)=> rrule.until && ymdOf(occ)>rrule.until;

  if(rrule.freq==="WEEKLY"){
    const days=(rrule.byday&&rrule.byday.length)?rrule.byday.slice():[start.getUTCDay()];
    days.sort((a,b)=>a-b);
    // começa na semana (domingo) da data base
    let weekSunday=new Date(start); weekSunday.setUTCDate(weekSunday.getUTCDate()-weekSunday.getUTCDay());
    while(weekSunday<=to && guard++<2000){
      for(const wd of days){
        const occ=new Date(weekSunday); occ.setUTCDate(occ.getUTCDate()+wd);
        if(occ<start) continue;
        if(past(occ)) return out;
        if(rrule.count && n>=rrule.count) return out;
        n++;
        if(within(occ)) out.push(ymdOf(occ));
      }
      weekSunday.setUTCDate(weekSunday.getUTCDate()+7*rrule.interval);
    }
    return out;
  }

  // DAILY / MONTHLY / YEARLY (e padrão quando não reconhecido → só a base)
  let occ=new Date(start);
  while(occ<=to && guard++<4000){
    if(past(occ)) break;
    if(rrule.count && n>=rrule.count) break;
    n++;
    if(within(occ)) out.push(ymdOf(occ));
    if(rrule.freq==="DAILY") occ.setUTCDate(occ.getUTCDate()+rrule.interval);
    else if(rrule.freq==="MONTHLY") occ.setUTCMonth(occ.getUTCMonth()+rrule.interval);
    else if(rrule.freq==="YEARLY") occ.setUTCFullYear(occ.getUTCFullYear()+rrule.interval);
    else break; // regra não suportada: fica só na base
  }
  return out;
}

// minutos entre dois "HH:MM" (para aplicar a duração às ocorrências)
function durMin(a,b){ if(!a||!b) return 60; const pa=a.split(":"),pb=b.split(":"); return Math.max(15,(+pb[0]*60+ +pb[1])-(+pa[0]*60+ +pa[1])); }
function addHM(hm,min){ const p=hm.split(":"); let t=(+p[0]*60+ +p[1])+min; t=((t%1440)+1440)%1440; return `${pad(Math.floor(t/60))}:${pad(t%60)}`; }

export function parseICS(text, opts){
  opts=opts||{};
  const fromStr=opts.fromYMD || "1970-01-01";
  const toStr=opts.toYMD || "2100-01-01";
  const lines=unfold(text).split("\n");
  const events=[];
  let cur=null;
  for(const raw of lines){
    const line=raw.trim(); if(!line) continue;
    if(line==="BEGIN:VEVENT"){ cur={exdates:[]}; continue; }
    if(line==="END:VEVENT"){ if(cur) events.push(cur); cur=null; continue; }
    if(!cur) continue;
    const pl=parseLine(line); if(!pl) continue;
    if(pl.name==="UID") cur.uid=pl.value.trim();
    else if(pl.name==="SUMMARY") cur.summary=pl.value.replace(/\\,/g,",").replace(/\\n/gi," ").replace(/\\;/g,";").trim();
    else if(pl.name==="LOCATION") cur.location=pl.value.replace(/\\,/g,",").replace(/\\n/gi," ").trim();
    else if(pl.name==="DTSTART"){ cur.dtstart=parseDtValue(pl.value,pl.params); }
    else if(pl.name==="DTEND"){ cur.dtend=parseDtValue(pl.value,pl.params); }
    else if(pl.name==="RRULE") cur.rrule=parseRRULE(pl.value);
    else if(pl.name==="EXDATE"){ for(const v of pl.value.split(",")){ const c=parseDtValue(v,pl.params); if(c) cur.exdates.push(`${c.y}-${pad(c.mo)}-${pad(c.d)}`); } }
    else if(pl.name==="STATUS" && /CANCELLED/i.test(pl.value)) cur.cancelled=true;
  }

  const out=[];
  for(const ev of events){
    if(ev.cancelled || !ev.dtstart) continue;
    const s=toSP(ev.dtstart);
    const e=ev.dtend?toSP(ev.dtend):null;
    const allDay=!!ev.dtstart.allDay;
    const startHM=allDay?null:(s.hm||"00:00");
    let endHM=allDay?null:(e&&e.hm?e.hm:addHM(startHM,60));
    const dur=allDay?0:durMin(startHM,endHM);
    const title=ev.summary||"(sem título)";
    const local=ev.location||"";
    const baseId=(ev.uid||("evt_"+s.date)).replace(/[^A-Za-z0-9_@.\-]/g,"").slice(0,80);
    const exset=new Set(ev.exdates||[]);

    let dates;
    if(ev.rrule && ev.rrule.freq){ dates=expandDates(s.date, ev.rrule, fromStr, toStr); }
    else { dates = (s.date>=fromStr && s.date<=toStr) ? [s.date] : []; }

    for(const d of dates){
      if(exset.has(d)) continue;
      out.push({
        id: baseId + "@" + d,
        title, date: d,
        start: allDay?"00:00":startHM,
        end: allDay?"00:00":(dur?addHM(startHM,dur):endHM),
        allDay, local
      });
    }
  }
  // ordena por data/hora e limita (segurança)
  out.sort((a,b)=> a.date<b.date?-1:a.date>b.date?1:(a.start<b.start?-1:a.start>b.start?1:0));
  return out.slice(0, 2000);
}
