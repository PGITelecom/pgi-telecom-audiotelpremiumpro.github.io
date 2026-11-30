// Provider-neutral service performance and settlement review. Aggregate data
// only; no caller identities, network requests, ledger writes or payout actions.
const fail=k=>{throw Object.assign(new Error("PGI_SERVICE_"+k),{code:"PGI_SERVICE_"+k,status:422});};
const REF=/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/;
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
function shape(v,keys,k){if(!obj(v)||Object.keys(v).some(x=>!keys.includes(x)))fail("INVALID_"+k);return v;}
function ref(v){if(typeof v!=="string"||!REF.test(v))fail("REFERENCE");return v;}
function integer(v,min=0,max=1000000000){if(!Number.isSafeInteger(v)||v<min||v>max)fail("INTEGER");return v;}
function utc(v){
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v))fail("TIME");
 const t=new Date(v);if(!Number.isFinite(t.getTime())||t.toISOString()!==v.replace("Z",".000Z"))fail("TIME");return t.getTime();
}
function day(v){if(typeof v!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(v))fail("DATE");return utc(v+"T00:00:00Z");}
function parisDay(now){if(!(now instanceof Date)||!Number.isFinite(now.getTime()))fail("TIME");const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
function sum(a){const n=a.reduce((s,x)=>s+BigInt(x),0n);if(n>BigInt(Number.MAX_SAFE_INTEGER)||n< -BigInt(Number.MAX_SAFE_INTEGER))fail("OVERFLOW");return Number(n);}
function ratio(n,d){return d?Number(BigInt(n)*10000n/BigInt(d)):null;}
function scope(v){if(v.business_unit!=="audiotel_platform")fail("SCOPE");}
function list(v,max){if(!Array.isArray(v)||v.length>max)fail("ROWS");return v;}
const METRICS=["offered","answered","abandoned","failed","other","answered_within_target","answer_wait_samples","answer_wait_seconds","busy_seconds"];
function summarizeWindow(w,slot,target,now){
 shape(w,["from_utc","to_utc","intervals","coverage_claimed"],"WINDOW");
 const from=utc(w.from_utc),to=utc(w.to_utc),step=slot*60000,expected=(to-from)/step;
 if(from%step!==0||to>now||!Number.isInteger(expected)||expected<1||expected>672)fail("WINDOW");
 const seen=new Set(),rows=[];
 for(const raw of list(w.intervals,672)){
  shape(raw,["start_utc",...METRICS],"INTERVAL");
  const t=utc(raw.start_utc);if(t<from||t>=to||(t-from)%step||seen.has(t))fail("INTERVAL");
  seen.add(t);const r={start_utc:raw.start_utc};
  for(const k of METRICS)r[k]=integer(raw[k]);
  if(sum([r.answered,r.abandoned,r.failed,r.other])!==r.offered||r.answered_within_target>r.answer_wait_samples||r.answer_wait_samples>r.answered||r.answer_wait_seconds>r.answer_wait_samples*86400||(!r.answer_wait_samples&&r.answer_wait_seconds))fail("COUNTS");
  rows.push(r);
 }
 const totals=Object.fromEntries(METRICS.map(k=>[k,sum(rows.map(r=>r[k]))]));
 const complete=seen.size===expected&&w.coverage_claimed===true;
 // Missing wait observations cannot be counted as either successful or late.
 const waitComplete=totals.answer_wait_samples===totals.answered;
 const kpis={answer_rate_bps:ratio(totals.answered,totals.offered),abandonment_rate_bps:ratio(totals.abandoned,totals.offered),failure_rate_bps:ratio(totals.failed,totals.offered),
 service_level_all_offered_bps:waitComplete?ratio(totals.answered_within_target,totals.offered):null,
 mean_answer_wait_seconds:totals.answer_wait_samples?totals.answer_wait_seconds/totals.answer_wait_samples:null,
 wait_sample_coverage_bps:ratio(totals.answer_wait_samples,totals.answered)};
 const hotspots=rows.filter(r=>r.offered>=target.minimum_interval_calls).sort((a,b)=>(b.abandoned+b.failed)-(a.abandoned+a.failed)||a.start_utc.localeCompare(b.start_utc)).slice(0,10).map(r=>({start_utc:r.start_utc,offered:r.offered,abandoned:r.abandoned,failed:r.failed,answer_rate_bps:ratio(r.answered,r.offered)}));
 const maxBusy=rows.length?Math.max(...rows.map(r=>r.busy_seconds)):null;
 // Workload lower bound only, not a simultaneous-call measurement or Erlang SLA.
 const peakEquivalent=maxBusy===null?null:Math.ceil(maxBusy/(slot*60));
 return {from_utc:w.from_utc,to_utc:w.to_utc,expected_intervals:expected,supplied_intervals:seen.size,missing_intervals:expected-seen.size,documentary_coverage_complete:complete,totals,kpis,hotspots,observed_peak_workload_equivalent_channels:peakEquivalent};
}
export function reviewServicePerformance(input={},now=new Date()){
 shape(input,["business_unit","service_reference","interval_minutes","metric_definition_reference","target","current","previous"],"PERFORMANCE");scope(input);ref(input.service_reference);ref(input.metric_definition_reference);
 if(![15,30,60].includes(input.interval_minutes)||!(now instanceof Date)||!Number.isFinite(now.getTime()))fail("WINDOW");
 const target=shape(input.target,["answer_within_seconds","minimum_answer_rate_bps","maximum_failure_rate_bps","minimum_service_level_bps","minimum_interval_calls","minimum_period_calls"],"TARGET");
 integer(target.answer_within_seconds,1,3600);integer(target.minimum_answer_rate_bps,0,10000);integer(target.maximum_failure_rate_bps,0,10000);integer(target.minimum_service_level_bps,0,10000);integer(target.minimum_interval_calls,1,1000000000);integer(target.minimum_period_calls,1,1000000000);
 const cur=summarizeWindow(input.current,input.interval_minutes,target,now.getTime());
 let prev=null,change=null;
 if(input.previous!=null){
  prev=summarizeWindow(input.previous,input.interval_minutes,target,now.getTime());
  if(utc(prev.to_utc)>utc(cur.from_utc)||prev.expected_intervals!==cur.expected_intervals)fail("NONCOMPARABLE_PERIOD");
  if(cur.documentary_coverage_complete&&prev.documentary_coverage_complete&&cur.totals.offered>=target.minimum_period_calls&&prev.totals.offered>=target.minimum_period_calls){
   change=Object.fromEntries(["answer_rate_bps","abandonment_rate_bps","failure_rate_bps","service_level_all_offered_bps"].map(k=>[k,cur.kpis[k]===null||prev.kpis[k]===null?null:cur.kpis[k]-prev.kpis[k]]));
  }
 }
 const alerts=[];
 if(!cur.documentary_coverage_complete)alerts.push("incomplete_period_coverage");
 if(cur.totals.offered<target.minimum_period_calls)alerts.push("insufficient_call_volume");
 if(cur.kpis.service_level_all_offered_bps===null&&cur.totals.offered)alerts.push("incomplete_wait_measurement");
 const eligible=cur.documentary_coverage_complete&&cur.totals.offered>=target.minimum_period_calls;
 if(eligible){
  if(cur.kpis.answer_rate_bps<target.minimum_answer_rate_bps)alerts.push("answer_rate_below_target");
  if(cur.kpis.failure_rate_bps>target.maximum_failure_rate_bps)alerts.push("failure_rate_above_target");
  if(cur.kpis.service_level_all_offered_bps!==null&&cur.kpis.service_level_all_offered_bps<target.minimum_service_level_bps)alerts.push("service_level_below_target");
 }
 return {schema_version:"pgi-service-performance/1",service_reference:input.service_reference,metric_definition_reference:input.metric_definition_reference,answer_within_seconds:target.answer_within_seconds,current:cur,previous:prev,change_bps:change,alerts,status:alerts.length?"review_required":"documentary_metrics_only",source_authenticated:false,actual_sla_compliance_verified:false,forecast_guaranteed:false,automatic_routing_authorized:false};
}
// Payout tracking uses actual contract due dates, not guessed industry schedules.
// Split beneficiary classes and do not infer payment from a provider statement.
export function reviewSettlementCalendar(input={},now=new Date()){
 shape(input,["business_unit","currency","carrier_reference","obligations"],"SETTLEMENT");scope(input);if(input.currency!=="EUR")fail("CURRENCY");ref(input.carrier_reference);
 const asOf=parisDay(now),at=day(asOf),seen=new Set();
 const rows=list(input.obligations,1000).map(r=>{
  shape(r,["obligation_reference","beneficiary_class","statement_reference","contract_reference","due_on","expected_micro_eur","reported_received_micro_eur","receipt_reference","disputed_micro_eur"],"OBLIGATION");
  const key=ref(r.obligation_reference);if(seen.has(key))fail("DUPLICATE_OBLIGATION");seen.add(key);
  if(!["pgi_own_commission","publisher_direct"].includes(r.beneficiary_class))fail("BENEFICIARY");
  ref(r.statement_reference);ref(r.contract_reference);
  const expected=integer(r.expected_micro_eur,0,1000000000000),received=r.reported_received_micro_eur==null?null:integer(r.reported_received_micro_eur,0,1000000000000),disputed=integer(r.disputed_micro_eur,0,expected);
  const receipt=r.receipt_reference==null?null:ref(r.receipt_reference),due=r.due_on==null?null:day(r.due_on);
  const days=due===null?null:(at-due)/86400000;
  const balance=received===null?null:Math.max(0,expected-received);
  const status=received===null||(!receipt&&received>0)?"receipt_evidence_missing":received>expected?"overpayment_review":disputed>0?"disputed_review":balance===0?"reported_settled_unverified":due===null?"contract_due_date_missing":days>0?"possible_overdue_balance":days===0?"due_today":"not_yet_due";
  return {obligation_reference:key,beneficiary_class:r.beneficiary_class,statement_reference:r.statement_reference,contract_reference:r.contract_reference,due_on:r.due_on??null,days_past_due:days===null?null:Math.max(0,days),expected_micro_eur:expected,reported_received_micro_eur:received,reported_balance_micro_eur:balance,disputed_micro_eur:disputed,status};
 });
 const groups={};for(const k of ["pgi_own_commission","publisher_direct"]){const a=rows.filter(r=>r.beneficiary_class===k);groups[k]={records:a.length,expected_micro_eur:sum(a.map(r=>r.expected_micro_eur)),possible_overdue_micro_eur:sum(a.filter(r=>r.status==="possible_overdue_balance").map(r=>r.reported_balance_micro_eur)),unresolved_evidence_count:a.filter(r=>["receipt_evidence_missing","contract_due_date_missing","disputed_review","overpayment_review"].includes(r.status)).length};}
 return {schema_version:"pgi-settlement-calendar/1",carrier_reference:input.carrier_reference,currency:"EUR",as_of:asOf,rows,by_beneficiary:groups,status:rows.length?"documentary_review":"no_obligations_supplied",bank_receipts_verified:false,legal_debt_verified:false,publisher_funds_counted_as_pgi_income:false,reminder_sent:false,payout_authorized:false};
}
// Quality and cost must share exactly the same scope and observation window.
// Pareto comparison avoids declaring the cheapest but degraded route the best.
export function reviewCarrierQualityCost(input={}){
 shape(input,["business_unit","currency","scope_reference","period_reference","minimum_calls","minimum_answer_rate_bps","maximum_failure_rate_bps","carriers"],"QUALITY_COST");scope(input);if(input.currency!=="EUR")fail("CURRENCY");ref(input.scope_reference);ref(input.period_reference);
 const min=integer(input.minimum_calls,1),answerMin=integer(input.minimum_answer_rate_bps,0,10000),failureMax=integer(input.maximum_failure_rate_bps,0,10000),seen=new Set();
 const rows=list(input.carriers,100).map(r=>{
  shape(r,["carrier_reference","scope_reference","period_reference","offered","answered","failed","abandoned","cost_per_comparable_minute_micro_eur","complete_cost_claimed","complete_quality_claimed"],"CARRIER");
  const key=ref(r.carrier_reference);if(seen.has(key))fail("DUPLICATE_CARRIER");seen.add(key);
  const offered=integer(r.offered),answered=integer(r.answered,0,offered),failed=integer(r.failed,0,offered),abandoned=integer(r.abandoned,0,offered);
  if(answered+failed+abandoned>offered)fail("COUNTS");
  const cost=r.cost_per_comparable_minute_micro_eur==null?null:integer(r.cost_per_comparable_minute_micro_eur,0,1000000000);
  const answer=ratio(answered,offered),failure=ratio(failed,offered),abandonment=ratio(abandoned,offered),reasons=[];
  if(r.scope_reference!==input.scope_reference||r.period_reference!==input.period_reference)reasons.push("scope_or_period_mismatch");
  if(offered<min)reasons.push("insufficient_volume");
  if(r.complete_cost_claimed!==true||cost===null)reasons.push("cost_unconfirmed");
  if(r.complete_quality_claimed!==true)reasons.push("quality_unconfirmed");
  if(answer!==null&&answer<answerMin)reasons.push("answer_rate_below_target");
  if(failure!==null&&failure>failureMax)reasons.push("failure_rate_above_target");
  return {carrier_reference:key,offered,answer_rate_bps:answer,failure_rate_bps:failure,abandonment_rate_bps:abandonment,cost_per_comparable_minute_micro_eur:cost,blockers:reasons};
 });
 const candidates=rows.filter(r=>!r.blockers.length);
 const better=(a,b)=>a.cost_per_comparable_minute_micro_eur<=b.cost_per_comparable_minute_micro_eur&&a.answer_rate_bps>=b.answer_rate_bps&&a.failure_rate_bps<=b.failure_rate_bps&&a.abandonment_rate_bps<=b.abandonment_rate_bps&&(a.cost_per_comparable_minute_micro_eur<b.cost_per_comparable_minute_micro_eur||a.answer_rate_bps>b.answer_rate_bps||a.failure_rate_bps<b.failure_rate_bps||a.abandonment_rate_bps<b.abandonment_rate_bps);
 const frontier=candidates.filter(r=>!candidates.some(x=>x!==r&&better(x,r))).map(r=>r.carrier_reference).sort();
 return {schema_version:"pgi-carrier-quality-cost/1",rows,non_dominated_documentary_candidates:frontier,status:frontier.length?"independent_review_required":"no_comparable_candidate",contract_and_quality_authenticated:false,carrier_selected:false,routing_change_authorized:false};
}
