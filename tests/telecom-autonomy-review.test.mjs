import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {auditCarrierInvoice,reviewCarrierMargin} from "../backend/src/carrier-cost-assurance.mjs";
import {planCarrierSwitchReview,CARRIER_SWITCH_GATES,reviewCarrierContractCalendar,reviewPortabilityCase,reviewTrafficTrend,reviewPublisherSignaletique,reviewNumberReuse} from "../backend/src/carrier-lifecycle-assurance.mjs";
import {reviewTelecomAutonomy,TELECOM_REVIEW_OPERATIONS} from "../backend/src/telecom-autonomy-review.mjs";
const scope={business_unit:"audiotel_platform",currency:"EUR"};
const invoice=()=>({...scope,period:"2026-10",carrier_reference:"CARRIER-A",invoice_reference:"INV-001",
 expected_contract_lines:[
 {charge_reference:"VOICE-001",contract_version:"RATE-V1",kind:"voice",voice:{duration_seconds:61,minimum_billable_seconds:60,billing_increment_seconds:30,rate_micro_eur_per_min:10000,connection_fee_micro_eur:2000,connected:true}},
 {charge_reference:"CREDIT-001",contract_version:"RATE-V1",kind:"credit",quantity:1,unit_micro_eur:5000}],
 invoice_lines:[{charge_reference:"VOICE-001",contract_version:"RATE-V1",amount_micro_eur:20000}],declared_invoice_total_micro_eur:20000,contract_coverage_claimed:true});
test("invoice audit applies contract rounding and recovers missing credits separately",()=>{
 const r=auditCarrierInvoice(invoice());
 assert.equal(r.expected_total_micro_eur,12000);
 assert.equal(r.invoiced_total_micro_eur,20000);
 assert.equal(r.possible_overcharge_or_missing_credit_micro_eur,8000);
 assert.equal(r.status,"review_required");
 assert.equal(r.claim_amount_verified,false);
 assert.equal(r.payment_authorized,false);
});
test("duplicate invoice lines, unmapped charges, changed rate version and false totals cannot pass",()=>{
 const i=invoice();
 assert.throws(()=>auditCarrierInvoice({...i,invoice_lines:[...i.invoice_lines,...i.invoice_lines]}),{code:"PGI_COST_DUPLICATE_CHARGE"});
 const r=auditCarrierInvoice({...i,invoice_lines:[{...i.invoice_lines[0],contract_version:"RATE-V2"},{charge_reference:"EXTRA-001",contract_version:"RATE-V1",amount_micro_eur:9000}],declared_invoice_total_micro_eur:20000});
 assert.ok(r.blockers.includes("invoice_total_mismatch"));
 assert.equal(r.unmapped_or_version_conflict_positive_charges_micro_eur,29000);
 assert.equal(r.possible_overcharge_or_missing_credit_micro_eur,5000);
});
test("consistent invoice without usage coverage is not considered matched evidence",()=>{
 const i=invoice();
 i.invoice_lines=[{charge_reference:"VOICE-001",contract_version:"RATE-V1",amount_micro_eur:17000},{charge_reference:"CREDIT-001",contract_version:"RATE-V1",amount_micro_eur:-5000}];i.declared_invoice_total_micro_eur=12000;
 assert.equal(auditCarrierInvoice(i).status,"documentary_match_only");
 assert.equal(auditCarrierInvoice({...i,contract_coverage_claimed:false}).status,"review_required");
 assert.throws(()=>auditCarrierInvoice({...i,invoice_lines:[]}),{code:"PGI_COST_INVOICE_EMPTY"});
});
const margin=()=>({...scope,period:"2026-10",carrier_reference:"CARRIER-A",billable_seconds:6000,own_commission_micro_eur:10000000,
 network_micro_eur:1000000,media_micro_eur:1000000,payment_micro_eur:500000,other_variable_micro_eur:0,fraud_provision_micro_eur:500000,fixed_micro_eur:2000000});
test("margin uses own commission only, full costs and private optional target",()=>{
 const r=reviewCarrierMargin({...margin(),private_target_micro_eur_per_min:60000});
 assert.equal(r.all_in_cost_micro_eur,5000000);
 assert.equal(r.contribution_before_tax_micro_eur,5000000);
 assert.equal(r.contribution_per_minute_micro_eur,50000);
 assert.equal(r.private_target_met,false);
 assert.equal(r.personal_net_profit_verified,false);
 assert.equal(reviewCarrierMargin(margin()).private_target_met,null);
 assert.throws(()=>reviewCarrierMargin({...margin(),publisher_funds_micro_eur:1000000}),{code:"PGI_COST_INVALID_MARGIN"});
 assert.throws(()=>reviewCarrierMargin({...margin(),payment_micro_eur:null}),{code:"PGI_COST_AMOUNT_OR_COUNT"});
});
test("zero volume and negative fractional contribution are not green",()=>{
 const z=reviewCarrierMargin({...margin(),billable_seconds:0,own_commission_micro_eur:0});
 assert.equal(z.contribution_per_minute_micro_eur,null);
 assert.ok(z.alerts.includes("negative_contribution"));
 const r=reviewCarrierMargin({...margin(),billable_seconds:61,own_commission_micro_eur:4999999});
 assert.equal(r.contribution_per_minute_micro_eur,-1);
});
test("comparable-period decline is detected and unrelated scope rejected",()=>{
 const p={period:"2026-09",billable_seconds:6000,contribution_micro_eur:6000000,same_contract_scope:true};
 assert.ok(reviewCarrierMargin({...margin(),previous_comparable:p}).alerts.includes("contribution_per_minute_declined"));
 assert.throws(()=>reviewCarrierMargin({...margin(),previous_comparable:{...p,same_contract_scope:false}}),{code:"PGI_COST_PRIOR_NOT_COMPARABLE"});
});
const now=new Date("2026-11-30T12:00:00Z");
const baseSwitch=()=>({business_unit:"audiotel_platform",source_carrier:"CARRIER-A",target_carrier:"CARRIER-B",scope_reference:"SWITCH-001",change_kind:"technical_route_only",numbers:[{number_e164:"+33890123456",assignment_reference:"ASSIGN-001",regulatory_assignor:"ASSIGNOR-A",rights_reference:"RIGHTS-001",target_route_verified:true,customer_continuity_verified:true}],active_calls:0,pending_portability:0,pending_settlement_reviewed:true,evidence:Object.fromEntries(CARRIER_SWITCH_GATES.map(k=>[k,{reference:"PROOF-001",document_sha256:"a".repeat(64),checked_on:"2026-11-01",valid_until:"2026-12-01"}]))});
test("carrier switch requires independent acceptance and never executes even with all documents",()=>{
 const r=planCarrierSwitchReview(baseSwitch(),now);
 assert.equal(r.status,"candidate_for_independent_cutover_review");
 assert.equal(r.routing_change_authorized,false);
 assert.equal(r.number_transfer_authorized,false);
 assert.equal(r.evidence_independently_verified,false);
 assert.equal(r.phases.length,6);
});
test("active calls, missing evidence, pending portability and expired proof prevent switching",()=>{
 const i=baseSwitch();i.active_calls=1;i.pending_portability=2;i.evidence.mgit_acceptance.valid_until="2026-11-29";delete i.numbers[0].rights_reference;
 const r=planCarrierSwitchReview(i,now);
 for(const code of ["mgit_acceptance","number_scope_incomplete","active_call_drain_not_verified","pending_portability_not_cleared"])assert.ok(r.blockers.includes(code));
 assert.equal(r.status,"blocked");
 assert.equal(r.routing_change_authorized,false);
 assert.throws(()=>planCarrierSwitchReview({...i,numbers:[...i.numbers,...i.numbers]},now),{code:"PGI_CARRIER_NUMBER_SCOPE"});
});
test("contract calendar treats notice separately from end and unknown renewal as unknown",()=>{
 const c={contract_reference:"CONTRACT-A",carrier_reference:"CARRIER-A",version_reference:"VERSION-1",effective_on:"2026-01-01",ends_on:"2026-12-31",notice_deadline:"2026-12-01",automatic_renewal:true};
 const r=reviewCarrierContractCalendar({business_unit:"audiotel_platform",contracts:[c]},now);
 assert.equal(r.contracts[0].events.find(x=>x.kind==="notice").priority,"urgent");
 assert.equal(r.contracts[0].events.find(x=>x.kind==="notice").days_remaining,1);
 assert.equal(reviewCarrierContractCalendar({business_unit:"audiotel_platform",contracts:[{...c,notice_deadline:null}]},now).contracts[0].unknown[0],"notice_deadline_unknown");
 assert.throws(()=>reviewCarrierContractCalendar({business_unit:"audiotel_platform",contracts:[{...c,ends_on:"2026-02-31"}]},now),{code:"PGI_CARRIER_DATE"});
});
test("portability review blocks ambiguous requests and never exposes RIO",()=>{
 const p={business_unit:"audiotel_platform",case_reference:"CASE-001",number_e164:"+33890123456",direction:"inbound",assignor_reference:"CARRIER-A",target_reference:"CARRIER-B",requested_on:"2026-12-02",status:"ambiguous",pending_submission:true};
 const r=reviewPortabilityCase(p,now);
 assert.ok(r.blockers.includes("check_existing_operator_state_before_any_submission"));
 assert.equal(r.rio_secret_returned,false);
 assert.equal(r.automatic_resubmission_authorized,false);
});
test("risk history requires adequate comparable coverage and never labels fraud",()=>{
 const p={business_unit:"audiotel_platform",carrier_reference:"CARRIER-A",baseline_counts:Array(14).fill(10),observed_count:80,comparable_complete_intervals:true};
 assert.equal(reviewTrafficTrend(p).status,"unusual_volume_review");
 assert.equal(reviewTrafficTrend(p).fraud_confirmed,false);
 assert.equal(reviewTrafficTrend({...p,baseline_counts:[10]}).status,"insufficient_comparable_history");
});
test("publisher public information review does not publish absent evidence",()=>{
 const r=reviewPublisherSignaletique({business_unit:"audiotel_platform",number_e164:"+33890123456",publisher_reference:"PUB-001"});
 assert.equal(r.status,"review_required");
 assert.ok(r.blockers.includes("annuaire_reference"));
 assert.equal(r.annuaire_publication_authorized,false);
});
test("unified review rejects unknown operations and cannot authorize side effects",async()=>{
 assert.ok(TELECOM_REVIEW_OPERATIONS.includes("carrier_switch"));
 await assert.rejects(()=>reviewTelecomAutonomy(null,{operation:"activate",input:{}}),{code:"PGI_TELECOM_REVIEW_OPERATION"});
 const r=await reviewTelecomAutonomy(null,{operation:"invoice_audit",input:invoice()});
 assert.equal(r.result.possible_overcharge_or_missing_credit_micro_eur,8000);
 assert.equal(r.network_activation_authorized,false);
 assert.equal(r.payment_authorized,false);
});
test("revenue recovery keeps shortfall and overage separate with no claim or fund transfer",async()=>{
 const p={source:"documentary_preview",statement_reference:"STATEMENT-001",reconciliation:{...scope,provider_key:"carrier-a",period:"2026-10",
 expected_rows:[{external_call_id:"CALL-A",expected_micro_eur:12000},{external_call_id:"CALL-B",expected_micro_eur:8000}],
 reported_rows:[{external_call_id:"CALL-A",reported_micro_eur:9000},{external_call_id:"CALL-B",reported_micro_eur:11000}]}};
 const r=await reviewTelecomAutonomy(null,{operation:"revenue_recovery",input:p});
 assert.equal(r.result.possible_shortfall_micro_eur,3000);
 assert.equal(r.result.possible_overage_micro_eur,3000);
 assert.equal(r.result.reconciliation.net_delta_micro_eur,0);
 assert.equal(r.result.claim_is_verified_receivable,false);
 assert.equal(r.result.complaint_sent,false);
});
test("revenue recovery can read stored PGI expectations without trusting supplied estimates",async()=>{
 const sql=[];
 const store={sql:{unsafe:async(s,params)=>{sql.push(s);if(s.includes("FROM carriers"))return [{id:1}];if(s.includes("FROM calls"))return [{external_call_id:"CALL-A",expected_ht:"0.012"}];throw Error("unexpected SQL");}}};
 const p={source:"pgi_ledger",statement_reference:"STATEMENT-001",reconciliation:{...scope,carrier_id:1,from_utc:"2026-10-01T00:00:00Z",to_utc:"2026-10-02T00:00:00Z",reported_rows:[{external_call_id:"CALL-A",reported_micro_eur:9000}]}};
 const r=await reviewTelecomAutonomy(store,{operation:"revenue_recovery",input:p});
 assert.equal(r.result.possible_shortfall_micro_eur,3000);
 assert.equal(r.result.reconciliation.expected_source,"pgi_stored_connected_call_expectations");
 assert.ok(sql.every(s=>s.startsWith("SELECT")));
 assert.equal(r.result.bank_receipt_verified,false);
});

test("each production Docker runtime includes the three pure review imports",()=>{
 for(const path of ["Dockerfile","infra/Dockerfile.platform","Dockerfile.vercel"]){
  const c=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const runtime=c.slice(c.lastIndexOf("FROM node:22-alpine"));
  for(const name of ["arcep-block-planner.mjs","economics-capacity.mjs","mgit-evidence.mjs"])assert.ok(runtime.includes("telephony/prelaunch-not-active/"+name),path+" misses "+name);
 }
});

test("released numbers require documented reuse dates and cleared rights",()=>{
 const p={business_unit:"audiotel_platform",number_e164:"+33890123456",assignment_reference:"ASSIGN-001",state:"released",release_on:"2026-11-15",rule_reference:"RULE-001",rights_reference:"RIGHTS-001",portability_cleared:true,complaints_cleared:true};
 assert.ok(reviewNumberReuse(p,now).blockers.includes("reuse_window_not_documented"));
 assert.ok(reviewNumberReuse({...p,reuse_not_before:"2026-12-01"},now).blockers.includes("reuse_window_not_elapsed"));
 const r=reviewNumberReuse({...p,reuse_not_before:"2026-11-30"},now);
 assert.equal(r.status,"documentary_candidate");
 assert.equal(r.reuse_authorized,false);
 assert.equal(r.allocation_authorized,false);
 assert.throws(()=>reviewNumberReuse({...p,reuse_not_before:"2026-11-01"},now),{code:"PGI_CARRIER_NUMBER_REUSE_INTERVAL"});
});
