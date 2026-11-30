// Documentary control plane for switching and contract lifecycle. No external
// calls, no provisioning, no database writes, no automatic failover.
import {createHash} from "node:crypto";
const ID=/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/;
const HEX=/^[a-f0-9]{64}$/;
const SVA=/^\+3389\d{7}$/;
const bad=k=>{throw Object.assign(new Error("PGI_CARRIER_"+k),{code:"PGI_CARRIER_"+k,status:422});};
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const shape=(v,keys,k)=>{if(!obj(v)||Object.keys(v).some(x=>!keys.includes(x)))bad("INVALID_"+k);return v;};
const ref=v=>{if(typeof v!=="string"||!ID.test(v))bad("REFERENCE");return v;};
const count=(v,max=1000000000)=>{if(!Number.isSafeInteger(v)||v<0||v>max)bad("COUNT");return v;};
const list=(v,max)=>{if(!Array.isArray(v)||v.length>max)bad("LIST");return v;};
const scope=v=>{if(v.business_unit!=="audiotel_platform")bad("SCOPE");};
function civil(v){
 if(typeof v!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(v))bad("DATE");
 const d=new Date(v+"T00:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)bad("DATE");
 return d.getTime();
}
function today(now){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))bad("DATE");
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(x=>[x.type,x.value]));
 return p.year+"-"+p.month+"-"+p.day;
}
function proof(v,at){
 if(v==null)return false;
 shape(v,["reference","document_sha256","checked_on","valid_until"],"EVIDENCE");
 ref(v.reference);
 if(typeof v.document_sha256!=="string"||!HEX.test(v.document_sha256))return false;
 const checked=civil(v.checked_on);
 return checked<=at&&(v.valid_until==null||civil(v.valid_until)>=at);
}
export const CARRIER_SWITCH_GATES=Object.freeze(["source_contract_and_exit_rights","target_contract_and_tariffs","number_rights_and_assignor","apnf_portability_or_routing_authorization","national_collectibility","mgit_acceptance","cdr_and_settlement_acceptance","publisher_payment_continuity","security_and_sip_acceptance","capacity_and_failure_drill","customer_and_service_continuity","rollback_authorization_and_rehearsal"]);
export function planCarrierSwitchReview(input={},now=new Date()){
 shape(input,["business_unit","source_carrier","target_carrier","scope_reference","change_kind","numbers","active_calls","pending_portability","pending_settlement_reviewed","evidence"],"SWITCH");
 scope(input);
 const source=ref(input.source_carrier),target=ref(input.target_carrier),scopeRef=ref(input.scope_reference);
 if(source===target||!["technical_route_only","regulated_number_transfer"].includes(input.change_kind))bad("SWITCH_KIND");
 const rows=list(input.numbers,1000),seen=new Set(),blockedNumbers=[];
 if(!rows.length)bad("EMPTY_NUMBER_SCOPE");
 for(const n of rows){
  shape(n,["number_e164","assignment_reference","regulatory_assignor","rights_reference","target_route_verified","customer_continuity_verified"],"NUMBER");
  if(typeof n.number_e164!=="string"||!SVA.test(n.number_e164)||seen.has(n.number_e164))bad("NUMBER_SCOPE");
  seen.add(n.number_e164);ref(n.assignment_reference);ref(n.regulatory_assignor);
  const reasons=[];
  if(n.rights_reference==null)reasons.push("number_rights_missing");else ref(n.rights_reference);
  if(n.target_route_verified!==true)reasons.push("target_route_unverified");
  if(n.customer_continuity_verified!==true)reasons.push("customer_continuity_unverified");
  if(reasons.length)blockedNumbers.push({number_e164:n.number_e164,reasons});
 }
 const at=civil(today(now));
 const evidence=shape(input.evidence??{},CARRIER_SWITCH_GATES,"SWITCH_EVIDENCE");
 const missing=CARRIER_SWITCH_GATES.filter(k=>!proof(evidence[k],at));
 const blockers=[...missing];
 if(blockedNumbers.length)blockers.push("number_scope_incomplete");
 if(input.active_calls==null||count(input.active_calls)>0)blockers.push("active_call_drain_not_verified");
 if(input.pending_portability==null||count(input.pending_portability)>0)blockers.push("pending_portability_not_cleared");
 if(input.pending_settlement_reviewed!==true)blockers.push("financial_continuity_not_reviewed");
 return Object.freeze({schema_version:"pgi-carrier-switch-review/1",scope_reference:scopeRef,source_carrier:source,target_carrier:target,change_kind:input.change_kind,number_count:rows.length,blocked_numbers:blockedNumbers,blockers,
  status:blockers.length?"blocked":"candidate_for_independent_cutover_review",
  phases:["freeze_scope_and_export_snapshot","verify_rights_and_target_acceptance","review_active_calls_and_pending_portability","independent_cutover_order","verify_network_tariff_and_cdr","reconcile_finance_and_review_rollback_window"],
  rollback_prerequisite:"independently_authorized_previous_route_and_unchanged_number_rights",
  evidence_independently_verified:false,contract_signature_authorized:false,routing_change_authorized:false,portability_submission_authorized:false,number_transfer_authorized:false,payout_authorized:false});
}
export function reviewCarrierContractCalendar(input={},now=new Date()){
 shape(input,["business_unit","contracts"],"CALENDAR");scope(input);
 const asOf=today(now),at=civil(asOf),seen=new Set();
 const contracts=list(input.contracts,250).map(r=>{
  shape(r,["contract_reference","carrier_reference","version_reference","effective_on","ends_on","notice_deadline","next_price_change_on","automatic_renewal"],"CONTRACT");
  const key=ref(r.contract_reference);if(seen.has(key))bad("DUPLICATE_CONTRACT");seen.add(key);ref(r.carrier_reference);ref(r.version_reference);
  const start=civil(r.effective_on),end=r.ends_on==null?null:civil(r.ends_on);
  if(end!==null&&end<start)bad("CONTRACT_INTERVAL");
  if(![true,false,null].includes(r.automatic_renewal))bad("RENEWAL_STATUS");
  const events=[];
  for(const [kind,v] of [["end",r.ends_on],["notice",r.notice_deadline],["price_change",r.next_price_change_on]]){
   if(v==null)continue;const date=civil(v);
   if(kind==="notice"&&end!==null&&date>end)bad("NOTICE_AFTER_END");
   const days=(date-at)/86400000;
   events.push({kind,date:v,days_remaining:days,priority:days<0?"past_requires_review":days<=7?"urgent":days<=30?"high":days<=90?"prepare":"monitor"});
  }
  const unknown=[];
  if(r.automatic_renewal===null)unknown.push("renewal_terms_unknown");
  if(r.automatic_renewal===true&&r.notice_deadline==null)unknown.push("notice_deadline_unknown");
  return {contract_reference:key,carrier_reference:r.carrier_reference,version_reference:r.version_reference,status:at<start?"future":end!==null&&at>end?"expired_or_renewal_unverified":"within_documented_dates",events,unknown};
 });
 return Object.freeze({schema_version:"pgi-carrier-contract-calendar/1",as_of:asOf,contracts,contract_documents_authenticated:false,renewal_or_termination_authorized:false,notification_sent:false});
}
export function reviewPortabilityCase(input={},now=new Date()){
 shape(input,["business_unit","case_reference","number_e164","direction","assignor_reference","target_reference","requested_on","rio_validation_reference","consent_reference","rights_reference","operator_acceptance_reference","pending_submission","status"],"PORTABILITY");scope(input);
 const id=ref(input.case_reference);
 if(typeof input.number_e164!=="string"||!SVA.test(input.number_e164)||!["inbound","outbound"].includes(input.direction))bad("PORTABILITY_SCOPE");
 ref(input.assignor_reference);ref(input.target_reference);
 if(input.assignor_reference===input.target_reference)bad("PORTABILITY_SAME_OPERATOR");
 const at=civil(today(now)),date=civil(input.requested_on);
 if(!["draft","eligibility","submitted","scheduled","completed","cancelled","ambiguous"].includes(input.status))bad("PORTABILITY_STATUS");
 const missing=[];
 for(const k of ["rio_validation_reference","consent_reference","rights_reference","operator_acceptance_reference"]){
  if(input[k]==null)missing.push(k);else ref(input[k]);
 }
 if(date<at&&["draft","eligibility"].includes(input.status))missing.push("requested_date_elapsed");
 if(input.pending_submission!==false||["submitted","scheduled","ambiguous","completed","cancelled"].includes(input.status))missing.push("check_existing_operator_state_before_any_submission");
 return Object.freeze({schema_version:"pgi-portability-case-review/1",case_reference:id,status:missing.length?"review_required":"documentary_candidate",blockers:missing,operator_state_authenticated:false,rio_secret_returned:false,automatic_resubmission_authorized:false,portability_submission_authorized:false});
}
function median(values){const a=[...values].sort((a,b)=>a-b),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;}
export function reviewTrafficTrend(input={}){
 shape(input,["business_unit","carrier_reference","baseline_counts","observed_count","comparable_complete_intervals"],"TREND");scope(input);
 const carrier=ref(input.carrier_reference),history=list(input.baseline_counts,90).map(v=>count(v,100000000));
 const observed=count(input.observed_count,100000000);
 if(history.length<14||input.comparable_complete_intervals!==true)return {schema_version:"pgi-traffic-trend/1",carrier_reference:carrier,status:"insufficient_comparable_history",fraud_confirmed:false,automatic_block_authorized:false};
 const m=median(history),mad=median(history.map(v=>Math.abs(v-m)));
 // Robust, transparent screening; never infer malicious behavior or forecast loss.
 const threshold=m+Math.max(20,6*mad,2*m);
 return Object.freeze({schema_version:"pgi-traffic-trend/1",carrier_reference:carrier,baseline_median:m,baseline_mad:mad,observed_count:observed,screening_threshold:threshold,status:observed>threshold?"unusual_volume_review":"no_volume_signal_in_supplied_data",source_authenticated:false,fraud_confirmed:false,automatic_block_authorized:false});
}
export function reviewPublisherSignaletique(input={}){
 shape(input,["business_unit","number_e164","publisher_reference","service_reference","tariff_reference","annuaire_reference","complaint_channel_reference","mgit_reference","evidence"],"SIGNALETIQUE");scope(input);
 if(typeof input.number_e164!=="string"||!SVA.test(input.number_e164))bad("NUMBER_SCOPE");
 ref(input.publisher_reference);
 const gaps=[];
 for(const k of ["service_reference","tariff_reference","annuaire_reference","complaint_channel_reference","mgit_reference"]){if(input[k]==null)gaps.push(k);else ref(input[k]);}
 const flags=["publisher_identity_reviewed","service_description_reviewed","public_price_matches_contract","complaint_channel_reviewed","annuaire_update_confirmed","mgit_trace_reviewed"];
 const ev=shape(input.evidence??{},flags,"SIGNALETIQUE_EVIDENCE");
 for(const k of flags)if(ev[k]!==true)gaps.push(k);
 return Object.freeze({schema_version:"pgi-sva-public-information-review/1",status:gaps.length?"review_required":"documentary_candidate",blockers:gaps,public_information_independently_verified:false,annuaire_publication_authorized:false,number_activation_authorized:false});
}

// Released numbers are not automatically reusable. The waiting period must
// come from the applicable rule and assignment record, not a hardcoded guess.
export function reviewNumberReuse(input={},now=new Date()){
 shape(input,["business_unit","number_e164","assignment_reference","state","release_on","reuse_not_before","rule_reference","rights_reference","portability_cleared","complaints_cleared"],"NUMBER_REUSE");scope(input);
 if(typeof input.number_e164!=="string"||!SVA.test(input.number_e164))bad("NUMBER_SCOPE");
 ref(input.assignment_reference);
 if(!["never_assigned","released","reserved","assigned","porting","blocked"].includes(input.state))bad("NUMBER_STATE");
 const at=civil(today(now)),gaps=[];
 if(!["never_assigned","released"].includes(input.state))gaps.push("number_not_available");
 for(const key of ["rule_reference","rights_reference"]){if(input[key]==null)gaps.push(key);else ref(input[key]);}
 if(input.state==="released"){
  if(input.release_on==null||input.reuse_not_before==null)gaps.push("reuse_window_not_documented");
  else {
   const released=civil(input.release_on),reuse=civil(input.reuse_not_before);
   if(reuse<released||released>at)bad("NUMBER_REUSE_INTERVAL");
   if(at<reuse)gaps.push("reuse_window_not_elapsed");
  }
  if(input.portability_cleared!==true)gaps.push("portability_not_cleared");
  if(input.complaints_cleared!==true)gaps.push("complaints_not_cleared");
 }
 return Object.freeze({schema_version:"pgi-sva-number-reuse-review/1",number_e164:input.number_e164,status:gaps.length?"blocked":"documentary_candidate",blockers:gaps,rights_independently_verified:false,reuse_authorized:false,allocation_authorized:false});
}
