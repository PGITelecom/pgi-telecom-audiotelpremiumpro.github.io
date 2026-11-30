// Scheduled revenue assurance, read-only and bounded. Reuse the canonical
// call-economics engine. Never convert absent records into zero profit.
import {callEconomicsSnapshot} from "./call-economics.mjs";
const HOUR=3600000;
const format=t=>new Date(t).toISOString().replace(".000Z","Z");
const count=v=>{if(!Number.isSafeInteger(v)||v<0||v>40000)throw Error("INVALID_ASSURANCE_COUNT");return v;};
function micro(v){
 if(typeof v!=="string"||! /^-?\d{1,20}(?:\.\d{1,6})?$/.test(v))throw Error("INVALID_ASSURANCE_AMOUNT");
 const neg=v.startsWith("-"),[a,b=""]=v.replace(/^-/,"").split(".");
 return (neg?-1n:1n)*(BigInt(a)*1000000n+BigInt(b.padEnd(6,"0")));
}
function decimal(n){const neg=n<0n,x=neg?-n:n;return (neg?"-":"")+String(x/1000000n)+"."+String(x%1000000n).padStart(6,"0");}
function summarize(r){
 const x=r.overview;
 const total=count(r.scoped_calls);
 if(!x||typeof x!=="object")throw Error("ASSURANCE_OVERVIEW_UNAVAILABLE");
 const evaluated=count(x.evaluable_calls),missing=count(x.missing_allocations),multiple=count(x.multiple_allocations),negative=count(x.negative_contribution_calls);
 if(evaluated+missing+multiple>total||negative>evaluated)throw Error("ASSURANCE_INCONSISTENT_COUNTS");
 if(!evaluated&&(x.net_contribution_ht!==null||x.gross_positive_contribution_ht!==null||x.gross_negative_contribution_ht!==null))throw Error("ASSURANCE_UNKNOWN_AMOUNT");
 const grossLoss=x.gross_negative_contribution_ht===null?0n:micro(x.gross_negative_contribution_ht);
 const grossGain=x.gross_positive_contribution_ht===null?0n:micro(x.gross_positive_contribution_ht);
 const net=evaluated?micro(x.net_contribution_ht):0n;
 if(grossLoss<0n||grossGain<0n||grossGain-grossLoss!==net||((grossLoss>0n)!==(negative>0)))throw Error("ASSURANCE_INCONSISTENT_AMOUNTS");
 return {total,evaluated,missing,multiple,negative,grossLoss,grossGain,net};
}
export function dailyAssuranceWindow(now){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))throw Error("ASSURANCE_INVALID_TIME");
 const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",hour:"2-digit",hourCycle:"h23"}).format(now));
 if(hour!==20&&hour!==21)throw Error("ASSURANCE_OUTSIDE_REPORT_WINDOW");
 // At the 21:00 fallback, use exactly the same 20:00 cutoff, not a moving window.
 const end=Math.floor(now.getTime()/HOUR)*HOUR-(hour-20)*HOUR;
 return {from_utc:format(end-24*HOUR),to_utc:format(end)};
}
export async function collectDailyRevenueAssurance(store,now=new Date()){
 let window;
 try{window=dailyAssuranceWindow(now);}catch{return {status:"unavailable",reason:"invalid_report_window"};}
 const base={schema_version:"pgi-daily-revenue-assurance/1",currency:"EUR",business_unit:"audiotel_platform",...window,bank_receipts_verified:false,full_costs_verified:false,automatic_tariff_change_authorized:false,payment_authorized:false};
 let queries=0;
 const attempt=async(from,to)=>{
  queries++;
  const r=await callEconomicsSnapshot(store,{business_unit:"audiotel_platform",currency:"EUR",from_utc:format(from),to_utc:format(to)},now);
  return summarize(r);
 };
 try{
  let parts;
  const from=Date.parse(window.from_utc),to=Date.parse(window.to_utc);
  try{parts=[await attempt(from,to)];}catch(error){
   if(error?.code!=="CALL_ECONOMICS_SPLIT_WINDOW_REQUIRED")throw error;
   // At most five reads, sequential, no unbounded retry and no overlapping windows.
   parts=[];
   for(let start=from;start<to;start+=6*HOUR)parts.push(await attempt(start,start+6*HOUR));
  }
  const total=parts.reduce((s,p)=>s+p.total,0),evaluated=parts.reduce((s,p)=>s+p.evaluated,0);
  const missing=parts.reduce((s,p)=>s+p.missing,0),multiple=parts.reduce((s,p)=>s+p.multiple,0),negative=parts.reduce((s,p)=>s+p.negative,0);
  const grossLoss=parts.reduce((s,p)=>s+p.grossLoss,0n),grossGain=parts.reduce((s,p)=>s+p.grossGain,0n),net=parts.reduce((s,p)=>s+p.net,0n);
  const alerts=[];
  if(total>evaluated)alerts.push("financial_data_incomplete");
  if(multiple)alerts.push("duplicate_allocation_review");
  if(negative)alerts.push("loss_making_calls_review");
  return {...base,status:total===0?"no_recorded_connected_calls":alerts.length?"review_required":"documentary_scope_only",query_count:queries,scoped_calls:total,evaluable_calls:evaluated,missing_allocations:missing,multiple_allocations:multiple,other_unevaluable_calls:total-evaluated-missing-multiple,negative_contribution_calls:negative,gross_negative_contribution_ht:evaluated?decimal(grossLoss):null,gross_positive_contribution_ht:evaluated?decimal(grossGain):null,net_contribution_ht:evaluated?decimal(net):null,alerts,
   period_coverage:"bounded_stored_records_only",profit_verified:false};
 }catch(error){
  return {...base,status:"unavailable",reason:error?.code==="CALL_ECONOMICS_SPLIT_WINDOW_REQUIRED"?"volume_limit_reached":"source_or_consistency_unavailable",query_count:queries,scoped_calls:null,evaluable_calls:null,gross_negative_contribution_ht:null,net_contribution_ht:null,profit_verified:false};
 }
}
export function revenueAssuranceLines(r){
 if(!r||r.status==="unavailable")return ["Protection automatique de la rentabilité : données indisponibles, aucun montant estimé.",""];
 const amount=v=>v==null?"N/D":v+" EUR HT";
 const lines=["Protection automatique de la rentabilité | appels connectés enregistrés",
  "Fenêtre fixe de 24 h UTC : "+r.from_utc+" à "+r.to_utc+" (fin exclue).",
  "Appels examinés : "+r.scoped_calls+" | évaluables : "+r.evaluable_calls,
  "Allocations manquantes : "+r.missing_allocations+" | multiples : "+r.multiple_allocations+" | autres non évaluables : "+r.other_unevaluable_calls,
  "Appels à contribution négative : "+r.negative_contribution_calls,
  "Contributions négatives cumulées (non compensées) : "+amount(r.gross_negative_contribution_ht),
  "Contributions positives cumulées : "+amount(r.gross_positive_contribution_ht),
  "Contribution nette enregistrée sur les seuls appels évaluables : "+amount(r.net_contribution_ht)];
 if(r.status==="no_recorded_connected_calls")lines.push("Aucun appel connecté enregistré dans le périmètre ; aucune rentabilité démontrée.");
 if(r.alerts.includes("financial_data_incomplete"))lines.push("ACTION : compléter les allocations et les coûts avant toute décision financière.");
 if(r.alerts.includes("duplicate_allocation_review"))lines.push("ACTION : vérifier les allocations multiples sans modifier automatiquement les comptes.");
 if(r.alerts.includes("loss_making_calls_review"))lines.push("ACTION : examiner les appels déficitaires et les coûts opérateurs.");
 lines.push("Périmètre Audiotel, hors charges générales et coûts non enregistrés. Ni bénéfice net, ni preuve bancaire, ni recouvrement ou changement tarifaire automatique.","");
 return lines;
}
