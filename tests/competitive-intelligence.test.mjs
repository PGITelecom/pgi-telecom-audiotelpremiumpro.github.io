import test from "node:test";
import assert from "node:assert/strict";
import {COMPETITIVE_AXES,reviewCompetitiveProgram,competitiveDailySignals,competitiveDailyLines} from "../backend/src/competitive-intelligence.mjs";
import {reviewTelecomAutonomy} from "../backend/src/telecom-autonomy-review.mjs";

const base={business_unit:"audiotel_platform",currency:"EUR",as_of:"2026-11-30"};
const review=(sections,adapter=async()=>{throw Error("unexpected adapter");})=>reviewCompetitiveProgram({...base,sections},adapter);
const offer={private_target_micro_eur_per_min:1000,complete_costs_claimed:true,candidates:[{reference:"OFFER-A",billable_seconds:60,own_revenue_micro_eur:5000,all_in_cost_micro_eur:1000,acquisition_cost_micro_eur:1000,contract_eligible_claimed:true},{reference:"OFFER-B",billable_seconds:60,own_revenue_micro_eur:5000,all_in_cost_micro_eur:5000,acquisition_cost_micro_eur:0,contract_eligible_claimed:true}]};
test("all fifteen axes are explicit and unknown sources never count as success",async()=>{
 const r=await review({});assert.equal(COMPETITIVE_AXES.length,15);assert.equal(r.coverage.supplied,0);assert.ok(Object.values(r.sections).every(s=>s.status==="not_supplied"));assert.equal(r.automatic_execution_authorized,false);
});
test("profit reuses the existing margin engine with isolated group scopes",async()=>{
 const m={carrier_reference:"CARRIER-A",period:"2026-11"};const seen=[];
 const r=await review({profit:[{scope_kind:"customer",scope_reference:"GROUP-A",margin:m},{scope_kind:"number",scope_reference:"GROUP-B",margin:m}]},async(op,input)=>{seen.push([op,input]);return {alerts:["private_target_not_met"]};});
 assert.equal(r.sections.profit.status,"margin_review");assert.equal(r.sections.profit.reviews[1].scope_kind,"number");assert.equal(seen.length,2);assert.equal(seen[0][1].currency,"EUR");
});
test("cash stress excludes uncertain inflows and tracks minimum daily cash",async()=>{
 const p={opening_own_cash_micro_eur:1000,complete_own_cash_scope_claimed:true,flows:[{reference:"FLOW-A",date:"2026-12-01",direction:"out",amount_micro_eur:2000,certainty:"contractual",own_funds_only:true},{reference:"FLOW-B",date:"2026-12-03",direction:"in",amount_micro_eur:3000,certainty:"scenario",own_funds_only:true}]};
 const r=(await review({cash:p})).sections.cash;assert.equal(r.horizons[0].base_closing_micro_eur,2000);assert.equal(r.horizons[0].stress_lowest_daily_close_micro_eur,-1000);assert.equal(r.status,"liquidity_review");assert.equal(r.bank_balance_verified,false);
 assert.equal((await review({cash:{...p,complete_own_cash_scope_claimed:false}})).sections.cash.status,"insufficient_evidence");
 await assert.rejects(()=>review({cash:{...p,flows:[{...p.flows[0],own_funds_only:false}]}}),{code:"PGI_COMPETITIVE_CASH_SCOPE"});
});
test("dispute and retention delegate without inventing authenticated claims or churn",async()=>{
 const seen=[];const r=await review({disputes:{},retention:{}},async(op,input)=>{seen.push(op);return {claim_verified:false,churn_probability:null};});
 assert.deepEqual(seen,["recovery_case","customer_economics"]);assert.equal(r.customer_contact_authorized,false);assert.equal(r.sections.disputes.review.claim_verified,false);
});
test("commercial ranking and offer never accept below-floor candidates",async()=>{
 const r=await review({sales:offer,offer});for(const axis of ["sales","offer"]){assert.equal(r.sections[axis].ranked.length,1);assert.equal(r.sections[axis].ranked[0].contribution_micro_eur,3000);assert.equal(r.sections[axis].rejected[0].reference,"OFFER-B");assert.equal(r.sections[axis].offer_sent,false);}
 assert.equal((await review({offer:{...offer,complete_costs_claimed:false}})).sections.offer.status,"insufficient_evidence");
});
test("healing cannot switch active calls or permit even a fully documented cutover",async()=>{
 const p={incident_reference:"INCIDENT-A",signal:"voice_unreachable",independent_probe_claimed:true,backup_route_ready_claimed:true,active_calls:1,pending_portability:0,approved_runbook_reference:"RUNBOOK-A",rollback_drill_claimed:true};
 const a=(await review({healing:p})).sections.healing;assert.ok(a.blockers.includes("active_calls"));
 const b=(await review({healing:{...p,active_calls:0}})).sections.healing;assert.equal(b.status,"independent_review_required");assert.equal(b.network_change_authorized,false);
});
test("network capacity compares observed and scenario peaks without certifying a forecast",async()=>{
 const p={capacity_sessions:100,peak_sessions:70,observed_intervals:14,comparable_complete_intervals:true,forecast_peak_sessions:90,warning_bps:8000};
 const r=(await review({network:p})).sections.network;assert.equal(r.status,"capacity_review");assert.equal(r.scenario_utilization_bps,9000);assert.equal(r.forecast_verified,false);assert.equal((await review({network:{...p,observed_intervals:13}})).sections.network.status,"insufficient_evidence");
});
test("fraud and carrier connector use existing domain validation",async()=>{
 const seen=[];const r=await review({fraud:{},connector:{}},async(op)=>{seen.push(op);return {fraud_confirmed:false,network_activation_authorized:false};});
 assert.deepEqual(seen,["risk_trend","carrier_profile"]);assert.equal(r.sections.fraud.review.fraud_confirmed,false);
});
test("backup restore evidence requires freshness and measured RPO and RTO",async()=>{
 const p={backup_reference:"BACKUP-A",backup_on:"2026-11-28",restore_on:"2026-11-29",integrity_check_claimed:true,isolated_restore_claimed:true,observed_rto_minutes:60,observed_rpo_minutes:20,target_rto_minutes:30,target_rpo_minutes:15,maximum_backup_age_days:1,maximum_drill_age_days:30};
 const r=(await review({recovery:p})).sections.recovery;assert.ok(r.failures.includes("backup_stale"));assert.ok(r.failures.includes("rpo_exceeded"));assert.ok(r.failures.includes("rto_exceeded"));assert.equal(r.restore_executed,false);
});
test("customer business intelligence requires non-overlapping call outcomes",async()=>{
 const p={offered:100,answered:70,abandoned:20,failed:10,complete_disjoint_outcomes_claimed:true,target_answer_bps:8000};
 const r=(await review({customer:p})).sections.customer;assert.equal(r.answer_bps,7000);assert.equal(r.status,"service_improvement_review");assert.equal(r.recommendations.length,2);assert.equal((await review({customer:{...p,failed:11}})).sections.customer.status,"insufficient_evidence");
});
test("support cannot disclose account information or send communications",async()=>{
 const p={case_reference:"CASE-A",category:"billing",identity_confirmed_claimed:false,account_scope_confirmed_claimed:true};
 const r=(await review({support:p})).sections.support;assert.equal(r.status,"identity_or_scope_review");assert.equal(r.customer_data_disclosed,false);assert.equal(r.response_sent,false);
 assert.equal((await review({support:{...p,category:"general_help"}})).sections.support.status,"generic_help_draft");
});
test("regulatory review highlights missing, stale and changed source evidence",async()=>{
 const p={maximum_review_age_days:7,sources:[{reference:"SOURCE-A",authority:"ARCEP",reviewed_on:"2026-11-01",change_detected_claimed:false}]};
 const r=(await review({regulatory:p})).sections.regulatory;assert.equal(r.sources[0].stale,true);assert.ok(r.missing_authorities.includes("AF2M"));assert.equal(r.live_monitoring,false);
});
test("competitive comparison excludes stale and noncomparable offers",async()=>{
 const p={comparison_scope_reference:"SCOPE-A",maximum_quote_age_days:7,quotes:[{reference:"PGI-A",observed_on:"2026-11-30",public_source_reference:"QUOTE-A",same_scope_claimed:true,own_cost_micro_eur:2000,own_quote:true},{reference:"RIVAL-A",observed_on:"2026-11-29",public_source_reference:"QUOTE-B",same_scope_claimed:true,own_cost_micro_eur:3000,own_quote:false},{reference:"RIVAL-B",observed_on:"2026-10-01",public_source_reference:"QUOTE-C",same_scope_claimed:true,own_cost_micro_eur:100,own_quote:false}]};
 const r=(await review({competition:p})).sections.competition;assert.equal(r.excluded_count,1);assert.equal(r.lowest_cost_gap_micro_eur,-1000);assert.equal(r.market_superiority_verified,false);
});
test("unknown axes, conflicting scopes, duplicate references and malformed amounts are rejected",async()=>{
 await assert.rejects(()=>review({execute:{}}),{code:"PGI_COMPETITIVE_SHAPE"});
 await assert.rejects(()=>review({disputes:{business_unit:"other"}},async()=>({})),{code:"PGI_COMPETITIVE_SCOPE"});
 await assert.rejects(()=>review({offer:{...offer,candidates:[offer.candidates[0],offer.candidates[0]]}}),{code:"PGI_COMPETITIVE_DUPLICATE_REFERENCE"});
 await assert.rejects(()=>review({offer:{...offer,candidates:[{...offer.candidates[0],own_revenue_micro_eur:1.5}]}}),{code:"PGI_COMPETITIVE_INTEGER"});
});
test("daily support priorities do not substitute zero for missing counters",()=>{
 const r=competitiveDailySignals({service:{critical_open:"2",first_response_overdue:1},system:{calls_total:10,calls_connected:8}});
 assert.ok(r.actions.includes("prioritize_critical_tickets"));assert.ok(r.actions.includes("support_coverage_incomplete"));assert.equal(r.recorded_connected_ratio_bps,8000);assert.equal(competitiveDailySignals({}).recorded_connected_ratio_bps,null);assert.equal(competitiveDailySignals({system:{calls_total:2,calls_connected:3}}).recorded_connected_ratio_bps,null);assert.ok(competitiveDailyLines({}).join(" ").includes("N/D"));
});

test("real administrative review dispatch reuses domain engines and rejects side effects",async()=>{
 const r=await reviewTelecomAutonomy(null,{operation:"competitive_program",input:{...base,sections:{profit:[{carrier_reference:"CARRIER-A",period:"2026-11",billable_seconds:60,own_commission_micro_eur:5000,network_micro_eur:1000,media_micro_eur:0,payment_micro_eur:0,other_variable_micro_eur:0,fraud_provision_micro_eur:0,fixed_micro_eur:0,private_target_micro_eur_per_min:1000}],fraud:{carrier_reference:"CARRIER-A",baseline_counts:Array(14).fill(10),observed_count:80,comparable_complete_intervals:true},disputes:{carrier_reference:"CARRIER-A",statement_reference:"STATEMENT-A",reconciliation_digest:"a".repeat(64),discrepancies:[{reference:"LINE-A",expected_ht:"2.00",reported_ht:"1.00"}]},retention:{period_reference:"PERIOD-A",customers:[],same_period_and_scope_claimed:true},connector:{schemaVersion:1,adapterKey:"example",carrier:{code:"EX",displayName:"Example"},capabilities:{directSip:false,cdr:false,settlements:false,portability:false},sip:{transport:"udp",authMode:"ip_acl",dnIsFormat:"e164",cliFormat:"e164",dtmf:"rfc2833",codecs:["PCMA"]},cdr:{delivery:"none",timezone:"Europe/Paris",fields:{}},settlement:{delivery:"none",currency:"EUR",fields:{}}}}}});
 assert.equal(r.result.sections.profit.reviews[0].contribution_before_tax_micro_eur,4000);
 assert.equal(r.result.sections.disputes.review.possible_shortfall_ht,"1.000000");
 assert.equal(r.result.sections.fraud.review.fraud_confirmed,false);
 assert.equal(r.result.sections.connector.review.valid,true);
 assert.equal(r.result.sections.retention.review.customer_count,0);
 assert.equal(r.network_activation_authorized,false);assert.equal(r.payment_authorized,false);assert.equal(r.result.automatic_execution_authorized,false);
});
