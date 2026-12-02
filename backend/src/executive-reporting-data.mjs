// Read-only management reporting. No customer identifiers, no new schema,
// no external services. One bounded read, with a server-side timeout.
const DAY=86400000;
export const REPORT_SOURCE="Neon / grand livre PGI, écritures EUR validées et contrepassations";
const DATE=/^\d{4}-\d{2}-\d{2}$/;
function validDate(v){return typeof v==="string"&&DATE.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function shift(d,n){return new Date(Date.parse(d)+n*DAY).toISOString().slice(0,10);}
function month(d,n){const [y,m]=d.split("-").map(Number);return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,10);}
function integer(v){if(typeof v!=="number"&&!(typeof v==="string"&&/^-?\d+$/.test(v)))return null;const n=Number(v);return Number.isSafeInteger(n)?n:null;}
function count(v){const x=integer(v);return x!==null&&x>=0?x:null;}
function sumKnown(rows,key){
 const values=rows.map(r=>r[key]).filter(v=>v!==null);
 if(!values.length)return null;
 const total=values.reduce((s,v)=>s+BigInt(v),0n);
 return total>=BigInt(Number.MIN_SAFE_INTEGER)&&total<=BigInt(Number.MAX_SAFE_INTEGER)?Number(total):null;
}
export function normalizeReportingData(raw,date){
 if(!validDate(date)||!raw||!Array.isArray(raw.ledger)||raw.ledger.length>800||!Array.isArray(raw.bank)||raw.bank.length>32)return null;
 const normalize=(rows,keys,from)=>{
  const seen=new Set(),out=[];
  for(const r of rows){
   if(!validDate(r?.day)||r.day<from||r.day>date||seen.has(r.day))return null;
   seen.add(r.day);
   const item={day:r.day};
   for(const k of keys){item[k]=integer(r[k]);if(r[k]!=null&&item[k]===null)return null;}
   out.push(item);
  }
  return out.sort((a,b)=>a.day.localeCompare(b.day));
 };
 const ledger=normalize(raw.ledger,["sales","vat","charges","products","third_party"],month(date,-13));
 const bank=normalize(raw.bank,["incoming","outgoing"],shift(date,-30));
 if(!ledger||!bank)return null;
 const byDay=new Map(ledger.map(r=>[r.day,r]));
 const bankToday=bank.find(r=>r.day===date);
 const series=(n)=>Array.from({length:n},(_,i)=>{const day=shift(date,i-n+1);return {label:day.slice(8)+"/"+day.slice(5,7),value:byDay.get(day)?.sales??null};});
 const months=Array.from({length:12},(_,i)=>{const from=month(date,i-12),to=month(date,i-11);return {label:from.slice(5,7)+"/"+from.slice(2,4),value:sumKnown(ledger.filter(r=>r.day>=from&&r.day<to),"sales")};});
 const range=(from,to,key="sales")=>sumKnown(ledger.filter(r=>r.day>=from&&r.day<to),key);
 const compare=(label,current,previous)=>({label,current,previous,delta:current===null||previous===null?null:integer(String(BigInt(current)-BigInt(previous))),percent:current===null||previous===null||previous<=0?null:(current-previous)/previous*100});
 const comparisons=[
  compare("Derniers jours révolus",range(shift(date,-1),date),range(shift(date,-2),shift(date,-1))),
  compare("7 jours révolus / 7 précédents",range(shift(date,-7),date),range(shift(date,-14),shift(date,-7))),
  compare("Dernier mois civil / précédent",range(month(date,-1),month(date,0)),range(month(date,-2),month(date,-1))),
  compare("Dernier mois civil / même mois N-1",range(month(date,-1),month(date,0)),range(month(date,-13),month(date,-12)))
 ];
 const today=byDay.get(date)||{};
 return {date,source:REPORT_SOURCE,today:{sales:today.sales??null,vat:today.vat??null,charges:today.charges??null,products:today.products??null,third_party:today.third_party??null,incoming:bankToday?.incoming??null,outgoing:bankToday?.outgoing??null},series7:series(7),series30:series(30),months,comparisons,active_accounts:count(raw.active_accounts),active_subscriptions:count(raw.active_subscriptions),conversation_seconds:count(raw.conversation_seconds),complaints_open:count(raw.complaints_open),complaints_resolved:count(raw.complaints_resolved),network_open:count(raw.network_open),network_resolved:count(raw.network_resolved),distribution_fee:integer(raw.distribution_fee),distribution_payout:integer(raw.distribution_payout),payout_marked_paid:integer(raw.payout_marked_paid),ledger_days:ledger.length,bank_days:bank.length};
}
export const REPORTING_SQL=[
 "WITH ledger AS (",
 " SELECT e.entry_date::text AS day,",
 " sum(l.credit_minor-l.debit_minor) FILTER(WHERE l.account_num LIKE '70%')::text AS sales,",
 " sum(l.credit_minor-l.debit_minor) FILTER(WHERE l.account_num LIKE '4457%')::text AS vat,",
 " sum(l.debit_minor-l.credit_minor) FILTER(WHERE l.account_num LIKE '6%')::text AS charges,",
 " sum(l.credit_minor-l.debit_minor) FILTER(WHERE l.account_num LIKE '7%')::text AS products,",
 " sum(l.credit_minor-l.debit_minor) FILTER(WHERE l.account_num LIKE '467%')::text AS third_party",
 " FROM platform_accounting_entries e JOIN platform_accounting_lines l ON l.entry_id=e.id",
 " WHERE e.status IN ('validated','reversal') AND e.currency='EUR' AND l.currency='EUR'",
 " AND e.entry_date >= $2::date AND e.entry_date <= $1::date",
 " GROUP BY e.entry_date",
 "), bank AS (",
 " SELECT booked_at::text AS day, sum(amount_minor) FILTER(WHERE amount_minor>0)::text AS incoming,",
 " sum(-amount_minor::numeric) FILTER(WHERE amount_minor<0)::text AS outgoing",
 " FROM platform_bank_transactions WHERE currency='EUR' AND reconciliation_state<>'ignored'",
 " AND booked_at >= $1::date-30 AND booked_at <= $1::date GROUP BY booked_at",
 ") SELECT COALESCE((SELECT jsonb_agg(to_jsonb(ledger)) FROM ledger),'[]'::jsonb) AS ledger,",
 " COALESCE((SELECT jsonb_agg(to_jsonb(bank)) FROM bank),'[]'::jsonb) AS bank,",
 " (SELECT count(*)::int FROM tenants WHERE tenant_type<>'internal' AND status='active') AS active_accounts,",
 " (SELECT count(*)::int FROM tenant_subscriptions s JOIN service_plans p ON p.id=s.service_plan_id JOIN tenants t ON t.id=s.tenant_id",
 " WHERE t.tenant_type<>'internal' AND p.plan_key='external-sva-access' AND s.status='active' AND s.current_period_end>now()) AS active_subscriptions,",
 " (SELECT sum(conversation_seconds)::text FROM calls WHERE started_at >= ($1::date::timestamp AT TIME ZONE 'Europe/Paris')",
 " AND started_at < (($1::date+1)::timestamp AT TIME ZONE 'Europe/Paris') AND call_status='connected') AS conversation_seconds,",
 " (SELECT count(*)::int FROM tenant_relation_cases c JOIN tenants t ON t.id=c.tenant_id",
 " WHERE t.tenant_type<>'internal' AND c.case_kind IN ('billing_dispute','payout_dispute','service_complaint') AND c.status NOT IN ('resolved','closed','cancelled')) AS complaints_open,",
 " (SELECT count(*)::int FROM tenant_relation_cases c JOIN tenants t ON t.id=c.tenant_id",
 " WHERE t.tenant_type<>'internal' AND c.case_kind IN ('billing_dispute','payout_dispute','service_complaint') AND c.status IN ('resolved','closed')",
 " AND COALESCE(c.resolved_at,c.closed_at)>=($1::date::timestamp AT TIME ZONE 'Europe/Paris') AND COALESCE(c.resolved_at,c.closed_at)<(($1::date+1)::timestamp AT TIME ZONE 'Europe/Paris')) AS complaints_resolved,",
 " (SELECT count(*)::int FROM telecom_incidents WHERE state='open') AS network_open,",
 " (SELECT count(*)::int FROM telecom_incidents WHERE state='resolved' AND resolved_at>=($1::date::timestamp AT TIME ZONE 'Europe/Paris') AND resolved_at<(($1::date+1)::timestamp AT TIME ZONE 'Europe/Paris')) AS network_resolved,",
 " (SELECT round(sum(d.platform_fee_ht)*100)::text FROM tenant_revenue_distributions d JOIN tenants t ON t.id=d.tenant_id WHERE t.tenant_type<>'internal' AND d.currency='EUR' AND d.period_end=$1::date AND d.status IN ('reconciled','payable','paid')) AS distribution_fee,",
 " (SELECT round(sum(d.net_payout_ht)*100)::text FROM tenant_revenue_distributions d JOIN tenants t ON t.id=d.tenant_id WHERE t.tenant_type<>'internal' AND d.currency='EUR' AND d.period_end=$1::date AND d.status IN ('reconciled','payable','paid')) AS distribution_payout,",
 " (SELECT round(sum(d.net_payout_ht)*100)::text FROM tenant_revenue_distributions d JOIN tenants t ON t.id=d.tenant_id WHERE t.tenant_type<>'internal' AND d.currency='EUR' AND d.status='paid' AND d.paid_at>=($1::date::timestamp AT TIME ZONE 'Europe/Paris') AND d.paid_at<(($1::date+1)::timestamp AT TIME ZONE 'Europe/Paris')) AS payout_marked_paid"
].join(" ");
export async function collectExecutiveReportingData(store,date){
 if(!validDate(date)||typeof store?.readSql?.begin!=="function")return null;
 try{
  return await store.readSql.begin("read only",async tx=>{
   await tx.unsafe("SET LOCAL statement_timeout = '2500ms'");
   const [r]=await tx.unsafe(REPORTING_SQL,[date,month(date,-13)]);
   return normalizeReportingData(r,date);
  });
 }catch{return null;}
}
const euro=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
export const money=v=>v==null?"N/D":euro.format(v/100);
export const numeric=v=>v==null?"N/D":new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(v);
export function financialReportLines(r){
 const x=r?.today||{};
 return [
  "Chiffre d'affaires HT comptabilisé (comptes 70, EUR) : "+money(x.sales),
  "TVA collectée comptabilisée (comptes 4457) : "+money(x.vat),
  "Charges comptabilisées (classe 6) : "+money(x.charges),
  "Produits comptabilisés (classe 7) : "+money(x.products),
  "Mouvement net des comptes 467 : "+money(x.third_party)+" (ne prouve pas le montant des fonds tiers détenus).",
  "Crédits bancaires importés EUR : "+money(x.incoming)+" (pas nécessairement des encaissements clients TTC).",
  "Débits bancaires importés EUR : "+money(x.outgoing)+" (pas nécessairement des charges).",
  "Encaissements clients TTC : N/D ; trésorerie disponible : N/D.",
  "Commissions HT enregistrées (distributions rapprochées, payables ou payées, fin de période ce jour) : "+money(r?.distribution_fee),
  "Reversements HT enregistrés sur ces mêmes distributions : "+money(r?.distribution_payout),
  "Reversements HT marqués payés ce jour : "+money(r?.payout_marked_paid)+" (pas une preuve bancaire).",
  "Reversements clients effectivement payés, commissions propres encaissées et fonds tiers : N/D sans rapprochement.",
  "Résultat net et marge nette : N/D ; objectif de 15 000 EUR nets mensuels : progression N/D.",
  "Source : "+REPORT_SOURCE+" ; banque : mouvements importés non ignorés. Données partielles, sans attestation d'exhaustivité. Absence d'écriture = N/D.",
  ...(r?.comparisons||[]).map(c=>c.label+" : "+money(c.current)+" / "+money(c.previous)+" ; variation "+money(c.delta)+" ; "+(c.percent===null?"N/D":(c.percent>0?"↑ ":c.percent<0?"↓ ":"→ ")+numeric(c.percent)+" %")+" (écritures enregistrées, non comparaison de CA certifié)."),
  ...(r?["Historique CA enregistré, 7 jours (jour courant provisoire) : "+r.series7.map(p=>p.label+" "+money(p.value)).join(" | "),
   "Historique CA enregistré, 30 jours (jour courant provisoire) : "+r.series30.map(p=>p.label+" "+money(p.value)).join(" | "),
   "Historique CA enregistré, 12 mois civils révolus : "+r.months.map(p=>p.label+" "+money(p.value)).join(" | ")]:["Historique du chiffre d'affaires : N/D."])
 ];
}
