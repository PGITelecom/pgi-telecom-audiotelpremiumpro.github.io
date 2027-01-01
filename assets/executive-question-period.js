import {requestedPeriod} from "./executive-answer-router.js";
const zone="Europe/Paris";
const dayParts=d=>Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d).filter(x=>x.type!=="literal").map(x=>[x.type,+x.value]));
function midnight(day){
 const target=Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),day.getUTCDate());let stamp=target;
 for(let i=0;i<3;i++){const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date(stamp)).filter(x=>x.type!=="literal").map(x=>[x.type,+x.value]));const shown=Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second);stamp+=target-shown;}
 return stamp;
}
export function questionRange(question,now=Date.now()){
 const period=requestedPeriod(question);if(!period||period==="custom")return null;
 const a=dayParts(new Date(now)),today=new Date(Date.UTC(a.year,a.month-1,a.day)),day=86400000;
 let from=today,to=new Date(+today+day);
 if(period==="yesterday"){from=new Date(+today-day);to=today;}
 else if(period==="7d")from=new Date(+today-6*day);
 else if(period==="week"||period==="last_week"){from=new Date(+today-((today.getUTCDay()+6)%7)*day);if(period==="last_week"){to=from;from=new Date(+from-7*day);}}
 else if(period==="month"||period==="last_month"){from=new Date(Date.UTC(a.year,a.month-1,1));if(period==="last_month"){to=from;from=new Date(Date.UTC(a.year,a.month-2,1));}}
 else if(period==="year")from=new Date(Date.UTC(a.year,0,1));
 return {period,from:new Date(midnight(from)).toISOString(),to:new Date(midnight(to)-1).toISOString()};
}
export async function fetchQuestionPeriod(q,c,s,answer,api,now=Date.now()){
 const r=questionRange(q,now);if(!r||!api?.summary||c?.assistantAuthorized!==true||c.demo)return null;
 try{const stats=await api.summary(r.from,r.to,c.market||undefined);if(!stats||typeof stats!=="object")return null;const t=Date.now();return answer(q,{...c,period:r.period,fresh:true,syncedAt:t,assistantScope:{...r,market:c.market},assistantStats:stats},s,t)}catch{return ["Les données de la période demandée ne sont pas accessibles pour le moment."]}
}
export function contextualQuestion(q,previous){
 if(!previous||!requestedPeriod(q)||!/^\s*(et\s+)?(hier|avant hier|aujourd.hui|ce jour|cette semaine|la semaine derni[eè]re|ce mois(-ci)?|le mois dernier|cette ann[eé]e|(?:les )?sept derniers jours|(?:les )?7 derniers jours)\s*[?!.]*\s*$/i.test(q))return q;
 const base=previous.replace(/\b(avant hier|hier|aujourd.hui|ce jour|depuis ce matin|cette semaine|(?:la )?semaine derni[eè]re|ce mois(-ci)?|(?:le )?mois dernier|cette ann[eé]e|(?:les )?(?:sept|7)(?: derniers)? jours)\b/gi,"").replace(/[?!.]+$/,"").trim();
 return base?base+" "+q.replace(/^\s*et\s+/i,""):q;
}
