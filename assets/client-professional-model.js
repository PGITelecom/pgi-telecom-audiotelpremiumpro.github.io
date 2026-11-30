// Pure presentation model; never infer a verified payout from an estimate.
export const finite=v=>v!==null&&v!==undefined&&v!==""&&typeof v!=="boolean"&&Number.isFinite(Number(v))?Number(v):null;
export function permitted(x,p,demo=false){const a=x?.user?.permissions;return demo||Array.isArray(a)&&(a.includes("*")||a.includes(p));}
export function currencyOf(x){const c=x?.tenant?.default_currency;return typeof c==="string"&&/^[A-Z]{3}$/.test(c)?c:null;}
export function identity(x){const t=x?.tenant?.public_id||x?.tenant?.id||x?.user?.tenant?.id,u=x?.user?.id;return t!=null&&u!=null?String(t)+":"+String(u):null;}
export function utcMonth(now){
 const d=new Date(now);if(!Number.isFinite(d.getTime()))return null;
 const from=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)),next=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1));
 return {from:from.toISOString(),to:d.toISOString(),key:from.toISOString().slice(0,7),elapsed:(d-from)/86400000,days:(next-from)/86400000};
}
export function monthMetrics(x,expected,demo=false){
 if(!expected||!x?.range||Date.parse(x.range.from)!==Date.parse(expected.from)||Date.parse(x.range.to)!==Date.parse(expected.to))return null;
 // A selected baseline may shorten a metric's effective period.
 const ranges=x.metric_ranges;
 if(!demo&&(!ranges||["calls","minutes","revenue","payout"].some(k=>!ranges[k]||Date.parse(ranges[k].from)!==Date.parse(expected.from))))return null;
 const rows=x.financial_by_currency;
 if(!Array.isArray(rows))return null;
 const sum=k=>rows.length&&rows.some(r=>finite(r[k])===null)?null:rows.reduce((s,r)=>s+Number(r[k]),0);
 const currency=currencyOf(x),finance=permitted(x,"finance.read",demo)&&!!currency;
 const own=rows.filter(r=>r.currency===currency),pays=Array.isArray(x.metric_net_payout_by_currency)?x.metric_net_payout_by_currency.filter(r=>r.currency===currency):null;
 const amount=(a,k)=>a&&a.length&&a.every(r=>finite(r[k])!==null)?a.reduce((s,r)=>s+Number(r[k]),0):null;
 return {currency,calls:sum("calls_total"),connected:sum("calls_connected"),abandoned:sum("calls_abandoned"),minutes:sum("billable_seconds")===null?null:sum("billable_seconds")/60,revenue:finance?amount(own,"generated_revenue_ttc"):null,payout:finance?amount(pays,"net_payout_ht"):null,finance,period:expected.key,from:expected.from,to:expected.to};
}
export function payoutCalendar(x,demo=false){
 if(!permitted(x,"finance.read",demo)||!Array.isArray(x.settlements))return null;
 return x.settlements.filter(r=>["payable","invoiced","reconciled"].includes(r.status)&&/^\d{4}-\d{2}-\d{2}/.test(String(r.payment_due_date||""))&&Number.isFinite(Date.parse(r.payment_due_date))&&finite(r.net_payout_ht)!==null&&/^[A-Z]{3}$/.test(r.currency||"")).map(r=>({date:String(r.payment_due_date).slice(0,10),currency:r.currency,net:finite(r.net_payout_ht),status:r.status})).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8);
}
export function customerSignals(x,demo=false){
 const result=[];
 if(permitted(x,"incidents.read",demo)){
  for(const a of (Array.isArray(x.operational_alerts)?x.operational_alerts:[]).slice(0,20))if(a&&a.state!=="resolved")result.push({kind:"Service",title:String(a.title||"Alerte de service").slice(0,180),detail:String(a.message||"Consulter le support").slice(0,250)});
 }
 if(x?.user?.email_verified===false)result.push({kind:"Compte",title:"Adresse e-mail à vérifier",detail:"Terminer la vérification pour sécuriser votre accès."});
 if(x?.tenant?.kyc_status&&x.tenant.kyc_status!=="verified")result.push({kind:"Compte",title:"Vérification d’identité",detail:"Consulter les étapes de mise en service."});
 if(permitted(x,"routing.read",demo))for(const r of (Array.isArray(x.portability_requests)?x.portability_requests:[]).slice(0,20))if(["action_required","failed"].includes(r.automation_state)||r.status==="awaiting_documents")result.push({kind:"Portabilité",title:"Dossier à examiner",detail:"Consulter le suivi de votre demande."});
 return result.slice(0,24);
}
export function advice(m){
 if(!m||m.calls===null||m.connected===null||m.abandoned===null||m.calls<20)return "Historique insuffisant pour proposer une optimisation fiable.";
 if(m.abandoned/m.calls>=.25)return "Examiner les horaires de disponibilité et les appels abandonnés avant de modifier le routage.";
 if(m.connected/m.calls<.75)return "Consulter les diagnostics d’appels pour identifier les causes de non-décroché.";
 return "Comparer l’activité par heure et par jour pour adapter vos disponibilités. Aucun gain financier n’est garanti.";
}
export function csvReport(m){
 if(!m)return null;
 const cell=v=>{if(v==null)return "";const s=String(v);return '"'+s.replaceAll('"','""')+'"';};
 return "\ufeff"+[["Indicateur","Valeur"],["Période UTC",m.period],["Début",m.from],["Arrêté au",m.to],["Appels",m.calls],["Décrochés",m.connected],["Abandons",m.abandoned],["Minutes facturables",m.minutes],["Devise",m.currency],...(m.finance?[["Montant service TTC",m.revenue],["Net HT rapproché/payable/payé sur appels de la période",m.payout]]:[]),["Nature","Synthèse informative, non facture ni preuve de paiement"]].map(r=>r.map(cell).join(";")).join("\r\n");
}

export function customerNextAction(x,demo=false){
 const action=(title,detail,anchor)=>({title,detail,anchor});
 if(x?.user?.email_verified===false)return action("Vérifier mon adresse e-mail","Sécuriser votre accès avant de poursuivre.", "client-activation-premium");
 if(x?.tenant?.kyc_status&&x.tenant.kyc_status!=="verified")return action("Finaliser mon identité","Consulter les validations nécessaires à la mise en service.","client-activation-premium");
 if(permitted(x,"incidents.read",demo)&&(x?.service_incidents||[]).some(i=>!["resolved","closed"].includes(i.status)&&["critical","high"].includes(i.severity)))return action("Examiner un incident de service","Suivre le dossier auprès du support.","client-service-center");
 if(permitted(x,"routing.read",demo)&&(x?.portability_requests||[]).some(r=>r.status==="awaiting_documents"||["action_required","failed"].includes(r.automation_state)))return action("Compléter mon dossier de portabilité","Vérifier les prochaines démarches dans le suivi.","client-routing");
 if(permitted(x,"finance.read",demo)&&x?.billing_summary?.premium_call_access===false)return action("Vérifier mon abonnement","Consulter les informations de facturation et d’accès.","client-finance");
 if(x?.tenant?.status==="pending")return action("Suivre ma mise en service","La validation du compte et de l’opérateur reste nécessaire.","client-activation-premium");
 if(permitted(x,"analytics.read",demo))return action("Examiner mes performances","Comparer les périodes et identifier les améliorations possibles.","client-analytics");
 return action("Consulter mon espace","Aucun blocage prioritaire identifié dans les données accessibles.","client-overview");
}
export function exportableMetrics(m,x,demo=false){
 if(!m)return null;
 return m.finance&&!permitted(x,"finance.export",demo)?{...m,finance:false,revenue:null,payout:null}:m;
}
