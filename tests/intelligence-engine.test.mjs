import test from "node:test";
import assert from "node:assert/strict";
import {forecastRecordedContribution,reviewCustomerEconomics,prepareRecoveryCase,coordinateDailyIntelligence,intelligenceReportLines} from "../backend/src/intelligence-engine.mjs";
import {reviewTelecomAutonomy} from "../backend/src/telecom-autonomy-review.mjs";
import {buildDailyReportText} from "../backend/src/daily-report.mjs";
const scope={business_unit:"audiotel_platform",currency:"EUR"};
const history=Array.from({length:28},(_,i)=>({date:new Date(Date.UTC(2026,10,2+i)).toISOString().slice(0,10),own_revenue_ht:"10.000000",recorded_cost_ht:"4.000000"}));
const forecast={...scope,as_of:"2026-11-30",horizon_days:7,history,same_accounting_basis:true,complete_periods_claimed:true};
test("forecast uses complete consecutive history and exact signed contribution",()=>{
 const r=forecastRecordedContribution(forecast);assert.equal(r.status,"documentary_scenario");assert.equal(r.scenario.base_contribution_ht,"42.000000");assert.equal(r.forecast_guaranteed,false);
 assert.equal(forecastRecordedContribution({...forecast,history:history.slice(1)}).scenario,null);
 assert.equal(forecastRecordedContribution({...forecast,complete_periods_claimed:false}).scenario,null);
 assert.throws(()=>forecastRecordedContribution({...forecast,history:[...history,history[0]]}),/DUPLICATE_DAY/);
 assert.equal(forecastRecordedContribution({...forecast,history:history.map(x=>({...x,recorded_cost_ht:"11.000000"}))}).scenario.base_contribution_ht,"-7.000000");
});
const customers={...scope,period_reference:"PERIOD-001",same_period_and_scope_claimed:true,customers:[{customer_reference:"CUSTOMER-001",active_number_days:60,period_days:30,own_revenue_ht:"60",recorded_cost_ht:"20",prior_connected_calls:100,current_connected_calls:40,comparable_complete_periods:true,acquisition_cost_ht:"10",observed_retention_months:6}]};
test("customer economics separates recorded contribution from retention signals and scenarios",()=>{
 const r=reviewCustomerEconomics(customers).rows[0];assert.equal(r.recorded_contribution_ht,"40.000000");assert.equal(r.own_revenue_per_active_number_day_ht,"1.000000");assert.equal(r.illustrative_lifetime_contribution_after_acquisition_ht,"230.000000");assert.ok(r.signals.includes("traffic_decline_review"));assert.equal(r.churn_probability,null);
 const unknown=reviewCustomerEconomics({...customers,customers:[{...customers.customers[0],recorded_cost_ht:null,comparable_complete_periods:false}]}).rows[0];assert.equal(unknown.recorded_contribution_ht,null);assert.equal(unknown.illustrative_lifetime_contribution_after_acquisition_ht,null);assert.ok(!unknown.signals.includes("traffic_decline_review"));
 assert.throws(()=>reviewCustomerEconomics({...customers,customers:[...customers.customers,...customers.customers]}),/DUPLICATE_CUSTOMER/);
});
const recovery={...scope,carrier_reference:"CARRIER-1",statement_reference:"STATEMENT-1",reconciliation_digest:"a".repeat(64),discrepancies:[{reference:"CALL-1",expected_ht:"2",reported_ht:null},{reference:"CALL-2",expected_ht:"1",reported_ht:"2"}]};
test("recovery preparation is deterministic and never nets distinct discrepancies or sends a claim",()=>{
 const r=prepareRecoveryCase(recovery);assert.equal(r.possible_shortfall_ht,"2.000000");assert.equal(r.possible_overage_ht,"1.000000");assert.equal(r.claim_verified,false);assert.equal(r.complaint_sent,false);assert.equal(r.case_reference,prepareRecoveryCase({...recovery,discrepancies:[...recovery.discrepancies].reverse()}).case_reference);
 assert.throws(()=>prepareRecoveryCase({...recovery,discrepancies:[recovery.discrepancies[0],recovery.discrepancies[0]]}),/DUPLICATE_LINE/);
});
const snapshots={date:"2026-11-30",revenue:{status:"review_required",alerts:["duplicate_allocation_review","loss_making_calls_review"],gross_negative_contribution_ht:"0.20"},exceptions:{available:true,data:{expiry_and_review_counts:{incomplete_settlements:0,disputed_settlements:1,carrier_contracts_expiring:0,direct_contracts_expiring:0,grants_expiring:0},overdue_candidates:[{}]}},wholesale:{available:true,data:{logical_routes:[{active_carrier:"A",active_connection_state:"active"}]}}};
test("orchestration prioritizes evidence and avoids adding overlapping economic risks",()=>{
 const r=coordinateDailyIntelligence(snapshots);assert.equal(r.tasks[0].priority,"critical");assert.ok(r.tasks.some(x=>x.code==="standby_review"));assert.ok(r.tasks.some(x=>x.code==="overdue_review"));assert.equal(r.review_reference,coordinateDailyIntelligence(snapshots).review_reference);assert.equal(r.financial_write_authorized,false);assert.equal(r.persistent_journal_written,false);
 const text=intelligenceReportLines(r).join("\n");assert.match(text,/Pilotage économique/);assert.match(buildDailyReportText("2026-11-30",{intelligence:r}),/allocations multiples/);
});
test("missing sources and counters require explicit review",()=>{
 const r=coordinateDailyIntelligence({date:"2026-11-30"});assert.equal(r.status,"partial");assert.equal(r.tasks.length,3);assert.ok(r.tasks.every(x=>x.code==="restore_evidence"));assert.equal(new Set(r.tasks.map(x=>x.reference)).size,3);
 const partial=coordinateDailyIntelligence({...snapshots,exceptions:{available:true,data:{expiry_and_review_counts:{},overdue_candidates:[]}}});assert.ok(partial.tasks.some(x=>x.code==="carrier_expiry_unknown"));
});
test("dispatcher exposes new documentary controls with existing safety gates",async()=>{
 const r=await reviewTelecomAutonomy(null,{operation:"contribution_forecast",input:forecast});assert.equal(r.result.scenario.base_contribution_ht,"42.000000");assert.equal(r.payment_authorized,false);assert.equal(r.network_activation_authorized,false);
});
