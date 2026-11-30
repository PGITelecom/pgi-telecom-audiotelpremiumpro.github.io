// Deterministic economic decision support, not an execution or accounting engine.
// No provider SDK, external I/O, credentials, personal data or financial writes.
import {createHash} from "node:crypto";
const fail=k=>{throw Object.assign(Error("PGI_INTELLIGENCE_"+k),{code:"PGI_INTELLIGENCE_"+k,status:422});};
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const shape=(x,keys,k)=>{if(!obj(x)||Object.keys(x).some(v=>!keys.includes(v)))fail(k);};
const ref=x=>{if(typeof x!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/.test(x))fail("REFERENCE");return x;};
const integer=(x,min=0,max=1000000000)=>{if(!Number.isSafeInteger(x)||x<min||x>max)fail("INTEGER");return x;};
const list=(x,max)=>{if(!Array.isArray(x)||x.length>max)fail("ROWS");return x;};
const scope=x=>{if(x.business_unit!=="audiotel_platform"||x.currency!=="EUR")fail("SCOPE");};
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
function day(x){if(typeof x!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(x))fail("DATE");const t=Date.parse(x+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==x)fail("DATE");return t/86400000;}
function amount(x){if(typeof x!=="string"||!/^-\d{1,20}(?:\.\d{1,6})?$|^\d{1,20}(?:\.\d{1,6})?$/.test(x))fail("AMOUNT");const [a,b=""]=x.replace(/^-/,"").split(".");return (x.startsWith("-")?-1n:1n)*(BigInt(a)*1000000n+BigInt(b.padEnd(6,"0")));}
function money(x){const s=x<0n?"-":"",v=x<0n?-x:x;return s+v/1000000n+"."+String(v%1000000n).padStart(6,"0");}
function floor(a,b){return a>=0n?a/b:-((-a+b-1n)/b);}
const safety={external_evidence_verified:false,financial_write_authorized:false,network_change_authorized:false,customer_contact_authorized:false};
export function forecastRecordedContribution(input={}){
 shape(input,["business_unit","currency","as_of","horizon_days","history","same_accounting_basis","complete_periods_claimed"],"FORECAST");scope(input);
 const end=day(input.as_of),h=integer(input.horizon_days,1,30);
 const rows=list(input.history,90).map(r=>{shape(r,["date","own_revenue_ht","recorded_cost_ht"],"HISTORY");const d=day(r.date),revenue=amount(r.own_revenue_ht),cost=amount(r.recorded_cost_ht);if(revenue<0n||cost<0n||d>=end)fail("HISTORY");return {d,revenue,cost};}).sort((a,b)=>a.d-b.d);
 if(rows.some((r,i)=>i>0&&r.d===rows[i-1].d))fail("DUPLICATE_DAY");
 const contiguous=rows.every((r,i)=>r.d===end-rows.length+i);
 const base={schema_version:"pgi-contribution-forecast/1",currency:"EUR",as_of:input.as_of,horizon_days:h,days_supplied:rows.length,...safety,forecast_guaranteed:false,net_profit_verified:false};
 if(rows.length<28||!contiguous||input.same_accounting_basis!==true||input.complete_periods_claimed!==true)return {...base,status:"insufficient_comparable_history",scenario:null};
 // Recent four full seven-day windows; conservative min/max scenarios, not confidence intervals.
 const recent=rows.slice(-28),weeks=Array.from({length:4},(_,i)=>recent.slice(i*7,i*7+7).reduce((s,r)=>s+r.revenue-r.cost,0n));
 const sorted=[...weeks].sort((a,b)=>a<b?-1:a>b?1:0),total=weeks.reduce((a,b)=>a+b,0n);
 const scale=(x,d)=>money(floor(x*BigInt(h),BigInt(d)));
 return {...base,status:"documentary_scenario",method:"last_28_days_weekly_range",scenario:{low_contribution_ht:scale(sorted[0],7),base_contribution_ht:scale(total,28),high_contribution_ht:scale(sorted[3],7)},coverage_independently_verified:false};
}
export function reviewCustomerEconomics(input={}){
 shape(input,["business_unit","currency","period_reference","customers","same_period_and_scope_claimed"],"CUSTOMERS");scope(input);ref(input.period_reference);
 const seen=new Set(),rows=list(input.customers,500).map(r=>{
  shape(r,["customer_reference","active_number_days","period_days","own_revenue_ht","recorded_cost_ht","prior_connected_calls","current_connected_calls","comparable_complete_periods","acquisition_cost_ht","observed_retention_months"],"CUSTOMER");
  const key=ref(r.customer_reference);if(seen.has(key))fail("DUPLICATE_CUSTOMER");seen.add(key);
  const days=integer(r.period_days,1,365),nd=integer(r.active_number_days,0,365000000);
  const prior=r.prior_connected_calls==null?null:integer(r.prior_connected_calls),cur=r.current_connected_calls==null?null:integer(r.current_connected_calls);
  const revenue=r.own_revenue_ht==null?null:amount(r.own_revenue_ht),cost=r.recorded_cost_ht==null?null:amount(r.recorded_cost_ht);
  if((revenue!==null&&revenue<0n)||(cost!==null&&cost<0n))fail("AMOUNT");
  const complete=input.same_period_and_scope_claimed===true&&r.comparable_complete_periods===true;
  const contribution=complete&&revenue!==null&&cost!==null?revenue-cost:null;
  const acquisition=r.acquisition_cost_ht==null?null:amount(r.acquisition_cost_ht);
  if(acquisition!==null&&acquisition<0n)fail("AMOUNT");
  const retention=r.observed_retention_months==null?null:integer(r.observed_retention_months,1,120);
  const trafficDecline=complete&&prior!==null&&cur!==null&&prior>=20&&cur*2<=prior;
  // Illustrative 30-day contribution extrapolation, no prediction of individual churn.
  const value=contribution!==null&&acquisition!==null&&retention!==null?floor(contribution*30n*BigInt(retention),BigInt(days))-acquisition:null;
  return {customer_reference:key,recorded_contribution_ht:contribution===null?null:money(contribution),own_revenue_per_active_number_day_ht:complete&&nd>0&&revenue!==null?money(floor(revenue,BigInt(nd))):null,illustrative_lifetime_contribution_after_acquisition_ht:value===null?null:money(value),signals:[...(trafficDecline?["traffic_decline_review"]:[]),...(contribution===null?["incomplete_economics"]:contribution<0n?["negative_contribution_review"]:[])],churn_probability:null};
 });
 return {schema_version:"pgi-customer-economics/1",period_reference:input.period_reference,rows,customer_count:rows.length,...safety,actual_lifetime_value_verified:false};
}
export function prepareRecoveryCase(input={}){
 shape(input,["business_unit","currency","carrier_reference","statement_reference","reconciliation_digest","discrepancies"],"RECOVERY");scope(input);
 const carrier=ref(input.carrier_reference),statement=ref(input.statement_reference);
 if(typeof input.reconciliation_digest!=="string"||!/^[a-f0-9]{64}$/.test(input.reconciliation_digest))fail("DIGEST");
 const seen=new Set(),rows=list(input.discrepancies,1000).map(r=>{
  shape(r,["reference","expected_ht","reported_ht"],"DISCREPANCY");const id=ref(r.reference);if(seen.has(id))fail("DUPLICATE_LINE");seen.add(id);
  const e=amount(r.expected_ht),a=r.reported_ht==null?null:amount(r.reported_ht);if(e<0n||(a!==null&&a<0n))fail("AMOUNT");
  return {reference:id,expected_ht:money(e),reported_ht:a===null?null:money(a),possible_shortfall_ht:money(a===null?e:e>a?e-a:0n),possible_overage_ht:money(a!==null&&a>e?a-e:0n),status:a===null?"reported_line_missing":e===a?"matched":"difference_review"};
 }).sort((a,b)=>a.reference.localeCompare(b.reference,"en"));
 const short=rows.reduce((s,r)=>s+amount(r.possible_shortfall_ht),0n),over=rows.reduce((s,r)=>s+amount(r.possible_overage_ht),0n);
 return {schema_version:"pgi-recovery-case/1",case_reference:hash([carrier,statement,input.reconciliation_digest,rows]),carrier_reference:carrier,statement_reference:statement,rows,possible_shortfall_ht:rows.length?money(short):null,possible_overage_ht:rows.length?money(over):null,status:!rows.length?"no_lines_supplied":short||over?"draft_review_required":"no_difference_in_supplied_lines",required_evidence:["authenticated_statement","complete_contract_and_tariffs","call_scope_and_completeness","beneficiary_allocation","bank_receipt_and_due_date"],...safety,claim_verified:false,complaint_sent:false};
}
// Use snapshots already collected by the existing scheduled report. No new
// database reads. Deterministic keys identify action types per report cutoff;
// amounts remain separate because these risks may overlap.
export function coordinateDailyIntelligence({date,revenue,exceptions,wholesale}={}){
 day(date);
 const tasks=[],journal=[];
 const task=(source,code,priority,detail)=>tasks.push({reference:hash([date,source,code]),source,code,priority,detail});
 const observe=(source,available)=>{journal.push({source,status:available?"recorded_snapshot":"unavailable"});if(!available)task(source,"restore_evidence","high","Rétablir la source avant de conclure.");};
 const rv=!!revenue&&revenue.status!=="unavailable"&&Array.isArray(revenue.alerts);
 observe("revenue",rv);
 if(rv){
  if(revenue.alerts.includes("financial_data_incomplete"))task("revenue","complete_allocations","high","Compléter les coûts et allocations des appels non évaluables.");
  if(revenue.alerts.includes("duplicate_allocation_review"))task("revenue","duplicate_allocations","critical","Vérifier les allocations multiples avant toute décision financière.");
  if(revenue.alerts.includes("loss_making_calls_review"))task("revenue","negative_contribution","high","Examiner les contributions négatives enregistrées : "+(revenue.gross_negative_contribution_ht??"N/D")+" EUR HT, hors charges non enregistrées.");
 }
 const ex=exceptions?.available===true&&obj(exceptions.data?.expiry_and_review_counts)&&Array.isArray(exceptions.data?.overdue_candidates);
 observe("settlement",ex);
 if(ex){
  const c=exceptions.data.expiry_and_review_counts;
  if(exceptions.data.overdue_candidates.length)task("settlement","overdue_review","high","Rapprocher les échéances candidates avec les encaissements et distinguer les bénéficiaires.");
  for(const [key,code,detail] of [["incomplete_settlements","complete_statements","Compléter les relevés incomplets."],["disputed_settlements","disputed_statements","Examiner les relevés en litige."],["carrier_contracts_expiring","carrier_expiry","Vérifier les échéances de contrats."],["direct_contracts_expiring","interconnection_expiry","Vérifier les échéances d'interconnexion."],["grants_expiring","number_expiry","Vérifier les échéances des attributions."]]){
   const n=c[key];if(!Number.isSafeInteger(n)||n<0)task("settlement",code+"_unknown","high","Compteur indisponible : "+key);
   else if(n>0)task("settlement",code,"high",detail+" Nombre enregistré : "+n);
  }
 }
 const routes=wholesale?.data?.logical_routes;
 const wh=wholesale?.available===true&&Array.isArray(routes);observe("routes",wh);
 if(wh&&routes.some(r=>r.active_carrier&&r.active_connection_state==="active"&&(!r.standby_carrier||!["ready","active","standby"].includes(r.standby_connection_state))))task("routes","standby_review","high","Vérifier les routes actives sans secours prêt ; aucune bascule automatique.");
 const order={critical:0,high:1};
 tasks.sort((a,b)=>order[a.priority]-order[b.priority]||a.code.localeCompare(b.code,"en"));
 return {schema_version:"pgi-intelligence-daily/1",date,review_reference:hash([date,journal,tasks]),journal,tasks,status:journal.some(x=>x.status==="unavailable")?"partial":tasks.length?"review_required":"no_signal_in_supplied_snapshots",...safety,persistent_journal_written:false,provider_data_authenticated:false};
}
export function intelligenceReportLines(r){
 if(!r)return ["Pilotage économique : indisponible.",""];
 const lines=["Pilotage économique | actions prioritaires","Sources : "+r.journal.map(x=>x.source+"="+x.status).join(", ")];
 for(const x of r.tasks.slice(0,10))lines.push("["+x.priority.toUpperCase()+"] "+x.detail);
 if(r.tasks.length>10)lines.push("Autres actions : "+(r.tasks.length-10)+" (voir le résultat complet).");
 if(!r.tasks.length)lines.push("Aucun signal dans les sources examinées ; aucune garantie de rentabilité.");
 if(r.persistent_journal_status)lines.push("Journal interne : "+(r.persistent_journal_written?"enregistré":"non confirmé ("+r.persistent_journal_status+")")+".");
 lines.push("Décisions financières, contrats, réclamations et changements réseau soumis aux validations existantes.","");return lines;
}
