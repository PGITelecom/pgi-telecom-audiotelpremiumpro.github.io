// Additive, read-only competitive decision support. No network, database or
// provider calls. No credentials, real customer identifiers or private targets in code.
const MAX=1_000_000_000_000;
const own=(o,k)=>Object.hasOwn(o,k);
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const bad=k=>{throw Object.assign(Error("PGI_COMPETITIVE_"+k),{code:"PGI_COMPETITIVE_"+k,status:422});};
const shape=(x,keys)=>{if(!obj(x)||Object.keys(x).some(k=>!keys.includes(k)))bad("SHAPE");return x;};
const integer=(x,min=0,max=MAX)=>{if(!Number.isSafeInteger(x)||x<min||x>max)bad("INTEGER");return x;};
const ref=x=>{if(typeof x!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/.test(x))bad("REFERENCE");return x;};
const bool=x=>{if(typeof x!=="boolean")bad("BOOLEAN");return x;};
const rows=(x,max=100)=>{if(!Array.isArray(x)||x.length>max)bad("ROWS");return x;};
function day(x){if(typeof x!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(x))bad("DATE");const t=Date.parse(x+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==x)bad("DATE");return t/86400000;}
const safe=x=>{if(x>BigInt(Number.MAX_SAFE_INTEGER)||x< -BigInt(Number.MAX_SAFE_INTEGER))bad("OVERFLOW");return Number(x);};
const floor=(a,b)=>a>=0n?a/b:-((-a+b-1n)/b);
const sum=x=>safe(x.reduce((a,b)=>a+BigInt(b),0n));
const rate=(a,s)=>s===0?null:safe(floor(BigInt(a)*60n,BigInt(s)));
const pct=(a,b)=>b===0?null:safe(BigInt(a)*10000n/BigInt(b));
function unique(x,parse){const seen=new Set();return rows(x).map(v=>{const r=parse(v);if(seen.has(r.reference))bad("DUPLICATE_REFERENCE");seen.add(r.reference);return r;});}
const result=(status,detail={})=>({status,...detail});
const insuff=()=>result("insufficient_evidence");
const scope={business_unit:"audiotel_platform",currency:"EUR"};
function scoped(x,withCurrency=true){if(!obj(x))bad("SHAPE");if(own(x,"business_unit")&&x.business_unit!==scope.business_unit)bad("SCOPE");if(own(x,"currency")&&(!withCurrency||x.currency!==scope.currency))bad("SCOPE");return {...x,business_unit:scope.business_unit,...(withCurrency?{currency:scope.currency}:{})};}
export const COMPETITIVE_AXES=Object.freeze(["profit","cash","disputes","retention","sales","offer","healing","network","fraud","recovery","connector","customer","support","regulatory","competition"]);
// Scenario cash flows must be PGI-owned (not publisher funds), unreceived/unpaid
// at cutoff and complete for each horizon. Uncertain incoming flows never fund stress case.
function cash(p,asOf){
 shape(p,["opening_own_cash_micro_eur","complete_own_cash_scope_claimed","flows"]);
 const opening=integer(p.opening_own_cash_micro_eur,-MAX,MAX),complete=bool(p.complete_own_cash_scope_claimed);
 const flows=unique(p.flows,r=>{shape(r,["reference","date","direction","amount_micro_eur","certainty","own_funds_only"]);const d=day(r.date);if(d<asOf||d>asOf+90||r.own_funds_only!==true||!["in","out"].includes(r.direction)||!["contractual","scenario"].includes(r.certainty))bad("CASH_SCOPE");return {reference:ref(r.reference),d,direction:r.direction,amount:integer(r.amount_micro_eur),certainty:r.certainty};});
 if(!complete)return insuff();
 const horizons=[30,60,90].map(h=>{let base=BigInt(opening),stress=base,min=stress;const grouped=new Map();for(const f of flows.filter(x=>x.d<=asOf+h)){const a=BigInt(f.amount);const entry=grouped.get(f.d)||{base:0n,stress:0n};entry.base+=f.direction==="in"?a:-a;entry.stress+=f.direction==="out"?-a:f.certainty==="contractual"?a:0n;grouped.set(f.d,entry);}
 for(const [,v] of [...grouped].sort((a,b)=>a[0]-b[0])){base+=v.base;stress+=v.stress;if(stress<min)min=stress;}
 return {days:h,base_closing_micro_eur:safe(base),stress_closing_micro_eur:safe(stress),stress_lowest_daily_close_micro_eur:safe(min)};});
 return result(horizons.some(x=>x.stress_lowest_daily_close_micro_eur<0)?"liquidity_review":"documentary_scenario",{horizons,bank_balance_verified:false,intraday_liquidity_verified:false,forecast_guaranteed:false});
}
function offers(p,forSales=false){
 shape(p,["private_target_micro_eur_per_min","complete_costs_claimed","candidates"]);
 const target=integer(p.private_target_micro_eur_per_min,0,100000000),complete=bool(p.complete_costs_claimed);
 const candidates=unique(p.candidates,r=>{shape(r,["reference","billable_seconds","own_revenue_micro_eur","all_in_cost_micro_eur","acquisition_cost_micro_eur","contract_eligible_claimed"]);const seconds=integer(r.billable_seconds,1,100000000000);const revenue=integer(r.own_revenue_micro_eur),cost=integer(r.all_in_cost_micro_eur),acquisition=integer(r.acquisition_cost_micro_eur);const eligible=bool(r.contract_eligible_claimed);const contribution=sum([revenue,-cost,-acquisition]);return {reference:ref(r.reference),contribution_micro_eur:contribution,contribution_per_minute_micro_eur:rate(contribution,seconds),target_met:BigInt(contribution)*60n>=BigInt(target)*BigInt(seconds),eligible};});
 if(!complete||!candidates.length)return insuff();
 const ranked=candidates.filter(r=>r.target_met&&r.eligible).sort((a,b)=>b.contribution_micro_eur-a.contribution_micro_eur||a.reference.localeCompare(b.reference,"en"));
 return result(ranked.length?"documentary_candidates":"no_eligible_candidate",{ranked,rejected:candidates.filter(r=>!r.target_met||!r.eligible),method:forSales?"scenario_contribution_not_conversion_probability":"scenario_contribution_after_costs",offer_sent:false,tariff_change_authorized:false});
}
function healing(p){
 shape(p,["incident_reference","signal","independent_probe_claimed","backup_route_ready_claimed","active_calls","pending_portability","approved_runbook_reference","rollback_drill_claimed"]);
 const id=ref(p.incident_reference);if(!["voice_unreachable","quality_degraded","queue_stalled"].includes(p.signal))bad("INCIDENT");
 const blockers=[];for(const k of ["independent_probe_claimed","backup_route_ready_claimed","rollback_drill_claimed"])if(!bool(p[k]))blockers.push(k);
 if(integer(p.active_calls)>0)blockers.push("active_calls");if(integer(p.pending_portability)>0)blockers.push("pending_portability");
 if(p.approved_runbook_reference==null)blockers.push("runbook_missing");else ref(p.approved_runbook_reference);
 return result(blockers.length?"blocked":"independent_review_required",{incident_reference:id,blockers,runbook_review:"use_existing_authorized_recovery_process",incident_closed:false,network_change_authorized:false});
}
function network(p){
 shape(p,["capacity_sessions","peak_sessions","observed_intervals","comparable_complete_intervals","forecast_peak_sessions","warning_bps"]);
 const cap=integer(p.capacity_sessions,1),peak=integer(p.peak_sessions),n=integer(p.observed_intervals,0,1000000),forecast=integer(p.forecast_peak_sessions),threshold=integer(p.warning_bps,1,10000);
 if(!bool(p.comparable_complete_intervals)||n<14)return insuff();
 const current=pct(peak,cap),projected=pct(forecast,cap);
 return result(Math.max(current,projected)>=threshold?"capacity_review":"no_threshold_signal",{observed_utilization_bps:current,scenario_utilization_bps:projected,forecast_verified:false,capacity_purchase_authorized:false});
}
function recovery(p,asOf){
 shape(p,["backup_reference","backup_on","restore_on","integrity_check_claimed","isolated_restore_claimed","observed_rto_minutes","observed_rpo_minutes","target_rto_minutes","target_rpo_minutes","maximum_backup_age_days","maximum_drill_age_days"]);
 const id=ref(p.backup_reference),b=day(p.backup_on),r=day(p.restore_on);if(b>asOf||r>asOf||r<b)bad("RECOVERY_DATE");
 const failures=[];if(asOf-b>integer(p.maximum_backup_age_days,0,365))failures.push("backup_stale");if(asOf-r>integer(p.maximum_drill_age_days,0,365))failures.push("drill_stale");
 for(const k of ["integrity_check_claimed","isolated_restore_claimed"])if(!bool(p[k]))failures.push(k);
 if(integer(p.observed_rto_minutes)>integer(p.target_rto_minutes,1))failures.push("rto_exceeded");if(integer(p.observed_rpo_minutes)>integer(p.target_rpo_minutes))failures.push("rpo_exceeded");
 return result(failures.length?"recovery_review":"documentary_drill_within_targets",{backup_reference:id,failures,restore_executed:false,recovery_verified:false});
}
function customer(p){
 shape(p,["offered","answered","abandoned","failed","complete_disjoint_outcomes_claimed","target_answer_bps"]);
 const offered=integer(p.offered),answered=integer(p.answered),abandoned=integer(p.abandoned),failed=integer(p.failed),target=integer(p.target_answer_bps,0,10000);
 if(!bool(p.complete_disjoint_outcomes_claimed)||!offered||sum([answered,abandoned,failed])!==offered)return insuff();
 const answer=pct(answered,offered);
 return result(answer<target?"service_improvement_review":"no_threshold_signal",{answer_bps:answer,abandoned_bps:pct(abandoned,offered),failed_bps:pct(failed,offered),recommendations:[...(abandoned?["review_staffing_and_wait_times"]:[]),...(failed?["review_carrier_and_sip_errors"]:[])],customer_report_published:false});
}
function support(p){
 shape(p,["case_reference","category","identity_confirmed_claimed","account_scope_confirmed_claimed"]);
 const id=ref(p.case_reference);if(!["general_help","billing","portability","fraud","service_outage","personal_data","other"].includes(p.category))bad("SUPPORT_CATEGORY");
 const identity=bool(p.identity_confirmed_claimed),account=bool(p.account_scope_confirmed_claimed);
 const generic=p.category==="general_help";return result(generic?"generic_help_draft":identity&&account?"specialist_review_required":"identity_or_scope_review",{case_reference:id,action:generic?"provide_public_help_only":"route_to_existing_authorized_support",customer_data_disclosed:false,response_sent:false});
}
function regulatory(p,asOf){
 shape(p,["maximum_review_age_days","sources"]);
 const age=integer(p.maximum_review_age_days,1,365);
 const sources=unique(p.sources,r=>{shape(r,["reference","authority","reviewed_on","change_detected_claimed"]);if(!["ARCEP","AF2M","DGCCRF","CNIL","ACPR"].includes(r.authority))bad("AUTHORITY");const d=day(r.reviewed_on);if(d>asOf)bad("DATE");return {reference:ref(r.reference),authority:r.authority,stale:asOf-d>age,change:bool(r.change_detected_claimed)};});
 const missing=["ARCEP","AF2M","DGCCRF","CNIL","ACPR"].filter(a=>!sources.some(s=>s.authority===a));
 return result(!sources.length?"insufficient_evidence":missing.length||sources.some(s=>s.stale||s.change)?"regulatory_review":"documentary_sources_current",{sources,missing_authorities:missing,live_monitoring:false,legal_compliance_certified:false});
}
function competition(p,asOf){
 shape(p,["comparison_scope_reference","maximum_quote_age_days","quotes"]);
 const scopeRef=ref(p.comparison_scope_reference),age=integer(p.maximum_quote_age_days,1,365);
 const quotes=unique(p.quotes,r=>{shape(r,["reference","observed_on","public_source_reference","same_scope_claimed","own_cost_micro_eur","own_quote"]);const d=day(r.observed_on);if(d>asOf)bad("DATE");return {reference:ref(r.reference),source:ref(r.public_source_reference),comparable:bool(r.same_scope_claimed)&&asOf-d<=age,cost:integer(r.own_cost_micro_eur),own:bool(r.own_quote)};});
 const ownQuotes=quotes.filter(q=>q.own);if(ownQuotes.length!==1||!ownQuotes[0].comparable)return insuff();
 const rivals=quotes.filter(q=>!q.own&&q.comparable).sort((a,b)=>a.cost-b.cost||a.reference.localeCompare(b.reference,"en"));
 if(!rivals.length)return insuff();
 return result("documentary_comparison",{comparison_scope_reference:scopeRef,own_cost_micro_eur:ownQuotes[0].cost,comparable_rivals:rivals,excluded_count:quotes.length-rivals.length-1,lowest_cost_gap_micro_eur:ownQuotes[0].cost-rivals[0].cost,market_superiority_verified:false,live_monitoring:false});
}
// Existing engines remain the source of truth for margin, disputes, customer
// economics, fraud signals and carrier profiles. The internal adapter is not
// user-supplied. Its operation names below are fixed, non-mutating and nonrecursive.
export async function reviewCompetitiveProgram(input,reviewExisting){
 shape(input,["business_unit","currency","as_of","sections"]);if(input.business_unit!==scope.business_unit||input.currency!==scope.currency)bad("SCOPE");
 const asOf=day(input.as_of);shape(input.sections,COMPETITIVE_AXES);
 if(typeof reviewExisting!=="function")bad("ADAPTER");
 const sections={},actions=[];
 for(const axis of COMPETITIVE_AXES){
  if(!own(input.sections,axis)){sections[axis]=result("not_supplied");continue;}
  const p=input.sections[axis];let r;
  switch(axis){
   case "profit":{const a=rows(p,30);const reviewed=[];const seen=new Set();for(const v of a){if(!obj(v))bad("SHAPE");const grouped=own(v,"margin");if(grouped)shape(v,["scope_kind","scope_reference","margin"]);const m=grouped?v.margin:v;if(!obj(m))bad("SHAPE");const kind=grouped?v.scope_kind:"carrier";if(!["carrier","customer","number","tariff_tier"].includes(kind))bad("MARGIN_SCOPE");const reference=ref(grouped?v.scope_reference:m.carrier_reference);const id=JSON.stringify([kind,reference,ref(m.carrier_reference),m.period]);if(seen.has(id))bad("DUPLICATE_REFERENCE");seen.add(id);reviewed.push({scope_kind:kind,scope_reference:reference,...await reviewExisting("margin",scoped(m))});}r=result(!reviewed.length?"insufficient_evidence":reviewed.some(v=>v.alerts.length)?"margin_review":"documentary_review",{reviews:reviewed});break;}
   case "cash":r=cash(p,asOf);break;
   case "disputes":r=result("documentary_review",{review:await reviewExisting("recovery_case",scoped(p))});break;
   case "retention":r=result("documentary_review",{review:await reviewExisting("customer_economics",scoped(p))});break;
   case "sales":r=offers(p,true);break;
   case "offer":r=offers(p);break;
   case "healing":r=healing(p);break;
   case "network":r=network(p);break;
   case "fraud":r=result("documentary_review",{review:await reviewExisting("risk_trend",scoped(p,false))});break;
   case "recovery":r=recovery(p,asOf);break;
   case "connector":r=result("documentary_review",{review:await reviewExisting("carrier_profile",p)});break;
   case "customer":r=customer(p);break;
   case "support":r=support(p);break;
   case "regulatory":r=regulatory(p,asOf);break;
   case "competition":r=competition(p,asOf);break;
  }
  sections[axis]=r;
 }
 for(const axis of COMPETITIVE_AXES){const s=sections[axis].status;actions.push({axis,priority:["cash","profit","disputes","healing","fraud","recovery","connector","regulatory"].includes(axis)?"high":"normal",status:s,action:s==="not_supplied"||s==="insufficient_evidence"?"collect_evidence":"review_existing_result",execution_authorized:false});}
 return {schema_version:"pgi-competitive-program/1",as_of:input.as_of,sections,actions,coverage:{supplied:COMPETITIVE_AXES.filter(a=>own(input.sections,a)).length,total:COMPETITIVE_AXES.length},status:"documentary_review_only",external_evidence_verified:false,automatic_execution_authorized:false,financial_write_authorized:false,network_change_authorized:false,customer_contact_authorized:false,production_configuration_changed:false};
}

// Existing daily fallback report can prioritize service queues from its already
// collected internal snapshot. No new reads, external polling or new scheduler.
export function competitiveDailySignals(snapshot={}){
 const service=obj(snapshot.service)?snapshot.service:{},system=obj(snapshot.system)?snapshot.system:{};
 const count=v=>typeof v==="string"&&/^\d{1,15}$/.test(v)?count(Number(v)):Number.isSafeInteger(v)&&v>=0?v:null;
 const critical=count(service.critical_open),first=count(service.first_response_overdue),resolve=count(service.resolution_overdue),total=count(system.calls_total),connected=count(system.calls_connected);
 const actions=[];
 if(critical===null||first===null||resolve===null)actions.push("support_coverage_incomplete");
 if(critical>0)actions.push("prioritize_critical_tickets");
 if(first>0)actions.push("prioritize_overdue_first_responses");
 if(resolve>0)actions.push("prioritize_overdue_resolutions");
 if(total===null||connected===null||connected>total||total===0)actions.push("connection_ratio_unavailable");
 return {actions,critical_open:critical,first_response_overdue:first,resolution_overdue:resolve,recorded_connected_ratio_bps:total>0&&connected!==null&&connected<=total?pct(connected,total):null,external_evidence_verified:false,automatic_execution_authorized:false};
}
export function competitiveDailyLines(snapshot){
 try{
  const r=competitiveDailySignals(snapshot);
  const names={support_coverage_incomplete:"Compléter les compteurs du support",prioritize_critical_tickets:"Traiter les tickets critiques en priorité",prioritize_overdue_first_responses:"Prioriser les premières réponses en retard",prioritize_overdue_resolutions:"Prioriser les résolutions en retard",connection_ratio_unavailable:"Ratio de connexion non évaluable"};
  const ratio=r.recorded_connected_ratio_bps===null?"N/D":(r.recorded_connected_ratio_bps/100).toFixed(2)+" %";
  return ["Pilotage complémentaire | support et trafic","Ratio appels connectés / appels enregistrés : "+ratio+" (pas un SLA).",r.actions.length?r.actions.map(a=>names[a]).join(" ; ")+".":"Aucun signal de priorité dans ces compteurs.","Autres revues concurrentielles : à alimenter avec les pièces contractuelles et historiques qualifiés.",""];
 }catch{return ["Pilotage complémentaire : indisponible.",""];}
}
