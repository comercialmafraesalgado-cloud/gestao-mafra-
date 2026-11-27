// ics.mjs — leitor de iCalendar (.ics) do Google Agenda → eventos simples para a Gestão Mafra.
// Somente leitura. Devolve eventos já no "relógio de parede" de São Paulo (America/Sao_Paulo),
// dentro de uma janela de datas. Expande as repetições comuns (RRULE).
//
// Escopo (v1):
//  • Horários em UTC ("Z") são convertidos para São Paulo. TZID=America/Sao_Paulo ou "flutuante"
//    são tratados como horário local de SP (caso normal de uma agenda brasileira).
//  • ⚠️ TZID ESTRANGEIRO (ex.: Europe/Lisbon) NÃO é convertido (fica como se fosse SP) — raro numa
//    agenda brasileira; se precisar, é melhoria futura.
//  • Eventos de VÁRIOS DIAS (não recorrentes) são divididos em um registro por dia.
//  • RRULE: DIÁRIA/SEMANAL/MENSAL/ANUAL com INTERVAL/COUNT/UNTIL e BYDAY (semanal). EXDATE respeitado.
//    Regras mensais/anuais "complexas" (BYDAY ordinal tipo "2TU", BYSETPOS, BYMONTHDAY) NÃO são
//    expandidas (mostram só a 1ª ocorrência) — melhor não mostrar do que mostrar na data errada.
//  • Ocorrência remanejada (RECURRENCE-ID) substitui a original (sem duplicar).

const TZ = "America/Sao_Paulo";
const WD = { SU:0, MO:1, TU:2, WE:3, TH:4, FR:5, SA:6 };

function pad(n){ return String(n).padStart(2,"0"); }
function ymdOf(dt){ return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth()+1)}-${pad(dt.getUTCDate())}`; }
function dateAtNoon(y,m,d){ return new Date(Date.UTC(y,m-1,d,12,0,0)); }
function daysInMonth(y,m1){ return new Date(Date.UTC(y,m1,0)).getUTCDate(); }
function toMinHM(hm){ const p=String(hm||"00:00").split(":"); return (+p[0]||0)*60+(+p[1]||0); }
// soma minutos a uma data/hora civil (em UTC, para não sofrer com fuso) → {date,hm}
function civilPlus(dateStr, hm, minutes){
  const [Y,M,D]=dateStr.split("-").map(Number);
  const dt=new Date(Date.UTC(Y,M-1,D,0,0) + (toMinHM(hm)+minutes)*60000);
  return { date:`${dt.getUTCFullYear()}-${pad(dt.getUTCMonth()+1)}-${pad(dt.getUTCDate())}`, hm:`${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}` };
}
function nextDay(dateStr){ return civilPlus(dateStr,"00:00",1440).date; }
function minutesBetween(d1,hm1,d2,hm2){
  const a=new Date(d1+"T00:00:00Z").getTime()+toMinHM(hm1)*60000;
  const b=new Date(d2+"T00:00:00Z").getTime()+toMinHM(hm2)*60000;
  return Math.max(15, Math.round((b-a)/60000));
}

function unfold(text){ return String(text||"").replace(/\r\n/g,"\n").replace(/\n[ \t]/g,""); }

function parseLine(line){
  const i = line.indexOf(":"); if(i<0) return null;
  const left = line.slice(0,i), value = line.slice(i+1);
  const parts = left.split(";");
  const name = parts.shift().toUpperCase();
  const params = {};
  for(const p of parts){ const j=p.indexOf("="); if(j>0) params[p.slice(0,j).toUpperCase()] = p.slice(j+1); }
  return { name, params, value };
}

function parseDtValue(value, params){
  const isDateOnly = (params && /DATE/.test(params.VALUE||"")) || /^\d{8}$/.test(value);
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if(!m) return null;
  return { y:+m[1], mo:+m[2], d:+m[3], hh:m[4]!=null?+m[4]:0, mi:m[5]!=null?+m[5]:0, allDay:isDateOnly, utc:m[7]==="Z" };
}
function ymdOfComp(c){ return `${c.y}-${pad(c.mo)}-${pad(c.d)}`; }

// componentes → relógio de parede de São Paulo {date,hm}
function toSP(c){
  if(c.allDay) return { date:ymdOfComp(c), hm:null };
  if(c.utc){
    const inst = new Date(Date.UTC(c.y, c.mo-1, c.d, c.hh, c.mi));
    const f = new Intl.DateTimeFormat("en-CA",{ timeZone:TZ, year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false });
    const p={}; for(const x of f.formatToParts(inst)) p[x.type]=x.value;
    return { date:`${p.year}-${p.month}-${p.day}`, hm:`${p.hour==="24"?"00":p.hour}:${p.minute}` };
  }
  return { date:ymdOfComp(c), hm:`${pad(c.hh)}:${pad(c.mi)}` };
}

// DURATION iCal (PnWnDTnHnMnS) → minutos
function durationToMin(s){
  const m=String(s).match(/^([+-]?)P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if(!m) return null;
  const sign=m[1]==="-"?-1:1;
  const min=(+(m[2]||0))*10080 + (+(m[3]||0))*1440 + (+(m[4]||0))*60 + (+(m[5]||0)) + Math.round((+(m[6]||0))/60);
  return sign*min;
}

function parseRRULE(value){
  const o={}; for(const kv of String(value).split(";")){ const [k,v]=kv.split("="); if(k) o[k.toUpperCase()]=v; }
  const r={ freq:(o.FREQ||"").toUpperCase(), interval:Math.max(1, parseInt(o.INTERVAL||"1",10)||1), count:o.COUNT?parseInt(o.COUNT,10):null, until:null, byday:[], complex:false };
  if(o.UNTIL){ const m=o.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/); if(m) r.until=`${m[1]}-${m[2]}-${m[3]}`; }
  if(o.BYDAY){
    const raw=o.BYDAY.split(",");
    if(raw.some(s=>/^[+-]?\d+/.test(s))) r.complex=true; // ordinal tipo 2TU/-1FR → não expandimos no mensal/anual
    r.byday=raw.map(s=>s.replace(/^[+-]?\d+/,"")).map(s=>WD[s.toUpperCase()]).filter(n=>n!=null);
  }
  if(o.BYSETPOS || o.BYMONTHDAY) r.complex=true;
  return r;
}

// expande as DATAS de início (YYYY-MM-DD) dentro da janela [from,to]
function expandDates(baseDateStr, rrule, fromStr, toStr){
  const [by,bm,bd]=baseDateStr.split("-").map(Number);
  const start=dateAtNoon(by,bm,bd);
  const to=new Date(toStr+"T23:59:59Z"), from=new Date(fromStr+"T00:00:00Z");
  const out=[]; let guard=0, n=0;
  const within=(occ)=> occ>=from && occ<=to;
  const past=(occ)=> rrule.until && ymdOf(occ)>rrule.until;
  const baseOnly=()=> (baseDateStr>=fromStr && baseDateStr<=toStr) ? [baseDateStr] : [];
  const toYear=+toStr.slice(0,4);

  if(rrule.freq==="WEEKLY"){
    const days=(rrule.byday&&rrule.byday.length)?rrule.byday.slice():[start.getUTCDay()];
    days.sort((a,b)=>a-b);
    let weekSunday=new Date(start); weekSunday.setUTCDate(weekSunday.getUTCDate()-weekSunday.getUTCDay());
    while(weekSunday<=to && guard++<2000){
      for(const wd of days){
        const occ=new Date(weekSunday); occ.setUTCDate(occ.getUTCDate()+wd);
        if(occ<start) continue;
        if(past(occ)) return out;
        if(rrule.count && n>=rrule.count) return out;
        n++; if(within(occ)) out.push(ymdOf(occ));
      }
      weekSunday.setUTCDate(weekSunday.getUTCDate()+7*rrule.interval);
    }
    return out;
  }

  if(rrule.freq==="MONTHLY"){
    if(rrule.complex) return baseOnly(); // "2ª terça" etc. → não arriscar data errada
    let y=by, mo=bm;
    while(guard++<2400){
      if(bd<=daysInMonth(y,mo)){
        const occ=dateAtNoon(y,mo,bd);
        if(occ>to) break;
        if(past(occ)) break;
        if(rrule.count && n>=rrule.count) break;
        n++; if(within(occ)) out.push(ymdOf(occ));
      }
      mo+=rrule.interval; while(mo>12){ mo-=12; y++; }
      if(y>toYear+2) break;
    }
    return out;
  }

  if(rrule.freq==="YEARLY"){
    if(rrule.complex) return baseOnly();
    let y=by;
    while(guard++<600){
      if(bd<=daysInMonth(y,bm)){
        const occ=dateAtNoon(y,bm,bd);
        if(occ>to) break;
        if(past(occ)) break;
        if(rrule.count && n>=rrule.count) break;
        n++; if(within(occ)) out.push(ymdOf(occ));
      }
      y+=rrule.interval;
      if(y>toYear+2) break;
    }
    return out;
  }

  if(rrule.freq==="DAILY"){
    let occ=new Date(start);
    while(occ<=to && guard++<4000){
      if(past(occ)) break;
      if(rrule.count && n>=rrule.count) break;
      n++; if(within(occ)) out.push(ymdOf(occ));
      occ.setUTCDate(occ.getUTCDate()+rrule.interval);
    }
    return out;
  }
  return baseOnly(); // frequência não suportada → só a base
}

// registros (um por dia) de um evento NÃO recorrente que pode durar vários dias
function spanRecords(s, allDay, endInfo){
  if(allDay){
    if(endInfo && endInfo.date>s.date){ // DTEND de all-day é EXCLUSIVO
      const out=[]; let d=s.date, guard=0;
      while(d<endInfo.date && guard++<400){ out.push({date:d,start:"00:00",end:"00:00",allDay:true}); d=nextDay(d); }
      return out.length?out:[{date:s.date,start:"00:00",end:"00:00",allDay:true}];
    }
    return [{date:s.date,start:"00:00",end:"00:00",allDay:true}];
  }
  const sHM=s.hm||"00:00";
  if(!endInfo || endInfo.date<=s.date){
    const eHM=(endInfo&&endInfo.hm)?endInfo.hm:civilPlus(s.date,sHM,60).hm;
    return [{date:s.date,start:sHM,end:eHM,allDay:false}];
  }
  const out=[]; let d=s.date, guard=0;
  while(d<=endInfo.date && guard++<400){
    if(d===s.date) out.push({date:d,start:sHM,end:"23:59",allDay:false});
    else if(d===endInfo.date){ if(endInfo.hm && endInfo.hm!=="00:00") out.push({date:d,start:"00:00",end:endInfo.hm,allDay:false}); }
    else out.push({date:d,start:"00:00",end:"23:59",allDay:false});
    d=nextDay(d);
  }
  return out.length?out:[{date:s.date,start:sHM,end:"23:59",allDay:false}];
}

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
    else if(pl.name==="SUMMARY") cur.summary=pl.value.replace(/\\,/g,",").replace(/\\n/gi," ").replace(/\\;/g,";").replace(/\\\\/g,"\\").trim();
    else if(pl.name==="LOCATION") cur.location=pl.value.replace(/\\,/g,",").replace(/\\n/gi," ").replace(/\\;/g,";").trim();
    else if(pl.name==="DTSTART") cur.dtstart=parseDtValue(pl.value,pl.params);
    else if(pl.name==="DTEND") cur.dtend=parseDtValue(pl.value,pl.params);
    else if(pl.name==="DURATION") cur.duration=pl.value.trim();
    else if(pl.name==="RRULE") cur.rrule=parseRRULE(pl.value);
    else if(pl.name==="RECURRENCE-ID"){ const c=parseDtValue(pl.value,pl.params); if(c) cur.recurrenceId=ymdOfComp(c); }
    else if(pl.name==="EXDATE"){ for(const v of pl.value.split(",")){ const c=parseDtValue(v,pl.params); if(c) cur.exdates.push(ymdOfComp(c)); } }
    else if(pl.name==="STATUS" && /CANCELLED/i.test(pl.value)) cur.cancelled=true;
  }

  // ocorrências remanejadas (RECURRENCE-ID): a data original vira EXDATE implícito do mestre
  const overrides={};
  for(const ev of events){ if(ev.recurrenceId && ev.uid){ (overrides[ev.uid]=overrides[ev.uid]||new Set()).add(ev.recurrenceId); } }

  const out=[];
  for(const ev of events){
    if(ev.cancelled || !ev.dtstart) continue;
    const s=toSP(ev.dtstart);
    const allDay=!!ev.dtstart.allDay;

    // fim: DTEND, ou DURATION, ou padrão
    let endInfo=null;
    if(ev.dtend){ endInfo=toSP(ev.dtend); }
    else if(ev.duration){ const mins=durationToMin(ev.duration); if(mins!=null && mins>0){ endInfo = allDay ? { date:civilPlus(s.date,"00:00",mins).date, hm:null } : civilPlus(s.date, s.hm||"00:00", mins); } }

    const title=ev.summary||"(sem título)";
    const local=ev.location||"";
    const baseId=(ev.uid||("evt_"+s.date)).replace(/[^A-Za-z0-9_@.\-]/g,"").slice(0,80);
    const exset=new Set(ev.exdates||[]);
    if(ev.uid && overrides[ev.uid]) for(const d of overrides[ev.uid]) exset.add(d);

    let recs;
    if(ev.rrule && ev.rrule.freq){
      // recorrente: 1 dia por ocorrência, com o horário da base
      const dates=expandDates(s.date, ev.rrule, fromStr, toStr);
      let eHM=null;
      if(!allDay){ eHM = (endInfo && endInfo.date===s.date) ? endInfo.hm : (endInfo ? "23:59" : civilPlus(s.date, s.hm||"00:00", 60).hm); }
      recs=dates.filter(d=>!exset.has(d)).map(d=>({ date:d, start:allDay?"00:00":(s.hm||"00:00"), end:allDay?"00:00":eHM, allDay }));
    } else {
      // não recorrente: pode durar vários dias
      recs=spanRecords(s, allDay, endInfo).filter(r=>r.date>=fromStr && r.date<=toStr && !exset.has(r.date));
    }

    for(const r of recs){
      out.push({ id: baseId + "@" + r.date, title, date:r.date, start:r.start, end:r.end, allDay:r.allDay, local });
    }
  }
  out.sort((a,b)=> a.date<b.date?-1:a.date>b.date?1:(a.start<b.start?-1:a.start>b.start?1:0));
  return out.slice(0, 4000);
}
