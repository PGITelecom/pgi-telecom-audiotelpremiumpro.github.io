import test from "node:test";
import assert from "node:assert/strict";
import {reviewServicePerformance,reviewSettlementCalendar,reviewCarrierQualityCost} from "../backend/src/service-performance-assurance.mjs";
import {reviewTelecomAutonomy} from "../backend/src/telecom-autonomy-review.mjs";
const now=new Date("2026-11-30T12:00:00Z");
const scope={business_unit:"audiotel_platform"};
const row=(start,offered,answered,abandoned,failed)=>({start_utc:start,offered,answered,abandoned,failed,other:offered-answered-abandoned-failed,answered_within_target:answered,answer_wait_samples:answered,answer_wait_seconds:answered*10,busy_seconds:answered*30});
const w=(date)=>({from_utc:date+"T09:00:00Z",to_utc:date+"T09:30:00Z",coverage_claimed:true,intervals:[row(date+"T09:00:00Z",100,90,8,2),row(date+"T09:15:00Z",10,2,6,2)]});
const performance=()=>({...scope,service_reference:"SERVICE-A",metric_definition_reference:"METRIC-V1",interval_minutes:15,target:{answer_within_seconds:20,minimum_answer_rate_bps:9000,maximum_failure_rate_bps:300,minimum_service_level_bps:8000,minimum_interval_calls:1,minimum_period_calls:20},current:w("2026-11-30")});
test("weighted call KPIs distinguish abandonment, failures and wait coverage",()=>{
 const r=reviewServicePerformance(performance(),now);
 assert.equal(r.current.kpis.answer_rate_bps,8363);
 assert.equal(r.current.kpis.abandonment_rate_bps,1272);
 assert.equal(r.current.kpis.failure_rate_bps,363);
 assert.equal(r.current.kpis.mean_answer_wait_seconds,10);
 assert.equal(r.current.kpis.service_level_all_offered_bps,8363);
 assert.ok(r.alerts.includes("answer_rate_below_target"));
 assert.ok(r.alerts.includes("failure_rate_above_target"));
 assert.equal(r.current.observed_peak_workload_equivalent_channels,3);
 assert.equal(r.actual_sla_compliance_verified,false);
});
test("missing periods, missing wait samples and zero volume never certify SLA",()=>{
 const p=performance();p.current.intervals.pop();p.current.intervals[0].answer_wait_samples=0;p.current.intervals[0].answered_within_target=0;p.current.intervals[0].answer_wait_seconds=0;
 const r=reviewServicePerformance(p,now);
 assert.equal(r.current.missing_intervals,1);
 assert.equal(r.current.kpis.service_level_all_offered_bps,null);
 assert.equal(r.status,"review_required");
 assert.ok(r.alerts.includes("incomplete_period_coverage"));
 const z=performance();z.current.intervals=z.current.intervals.map(x=>row(x.start_utc,0,0,0,0));
 const out=reviewServicePerformance(z,now);
 assert.equal(out.current.kpis.answer_rate_bps,null);
 assert.ok(out.alerts.includes("insufficient_call_volume"));
});
test("duplicate buckets, impossible counts, and overlapping comparisons fail closed",()=>{
 const p=performance();p.current.intervals[1]=p.current.intervals[0];
 assert.throws(()=>reviewServicePerformance(p,now),{code:"PGI_SERVICE_INTERVAL"});
 const q=performance();q.current.intervals[0].answered=101;
 assert.throws(()=>reviewServicePerformance(q,now),{code:"PGI_SERVICE_COUNTS"});
 assert.throws(()=>reviewServicePerformance({...performance(),previous:w("2026-11-30")},now),{code:"PGI_SERVICE_NONCOMPARABLE_PERIOD"});
 const r=reviewServicePerformance({...performance(),previous:w("2026-11-29")},now);
 assert.equal(r.change_bps.answer_rate_bps,0);
});
const settlement=()=>({...scope,currency:"EUR",carrier_reference:"CARRIER-A",obligations:[
 {obligation_reference:"OWN-001",beneficiary_class:"pgi_own_commission",statement_reference:"STATEMENT-001",contract_reference:"CONTRACT-001",due_on:"2026-11-29",expected_micro_eur:100000,reported_received_micro_eur:40000,receipt_reference:"RECEIPT-001",disputed_micro_eur:0},
 {obligation_reference:"PUB-001",beneficiary_class:"publisher_direct",statement_reference:"STATEMENT-001",contract_reference:"CONTRACT-001",due_on:"2026-11-29",expected_micro_eur:500000,reported_received_micro_eur:0,disputed_micro_eur:0}]});
test("settlement aging separates platform revenue and publisher funds",()=>{
 const r=reviewSettlementCalendar(settlement(),now);
 assert.equal(r.by_beneficiary.pgi_own_commission.possible_overdue_micro_eur,60000);
 assert.equal(r.by_beneficiary.publisher_direct.possible_overdue_micro_eur,500000);
 assert.equal(r.publisher_funds_counted_as_pgi_income,false);
 assert.equal(r.bank_receipts_verified,false);
 assert.equal(r.payout_authorized,false);
});
test("unknown receipts, disputed amounts, unknown due dates and duplicate references stay distinct",()=>{
 const p=settlement();p.obligations[0].reported_received_micro_eur=null;
 p.obligations[1].disputed_micro_eur=1000;
 let r=reviewSettlementCalendar(p,now);
 assert.equal(r.rows[0].status,"receipt_evidence_missing");
 assert.equal(r.rows[1].status,"disputed_review");
 assert.equal(r.by_beneficiary.pgi_own_commission.possible_overdue_micro_eur,0);
 p.obligations[1].disputed_micro_eur=0;p.obligations[1].due_on=null;
 assert.equal(reviewSettlementCalendar(p,now).rows[1].status,"contract_due_date_missing");
 p.obligations.push(p.obligations[0]);
 assert.throws(()=>reviewSettlementCalendar(p,now),{code:"PGI_SERVICE_DUPLICATE_OBLIGATION"});
});
const carrier=(key,answered,failed,cost)=>({carrier_reference:key,scope_reference:"SCOPE-A",period_reference:"PERIOD-A",offered:100,answered,failed,abandoned:100-answered-failed,cost_per_comparable_minute_micro_eur:cost,complete_cost_claimed:true,complete_quality_claimed:true});
const comparison=()=>({...scope,currency:"EUR",scope_reference:"SCOPE-A",period_reference:"PERIOD-A",minimum_calls:20,minimum_answer_rate_bps:8500,maximum_failure_rate_bps:500,carriers:[carrier("CARRIER-A",90,2,10000),carrier("CARRIER-B",95,1,12000),carrier("CARRIER-C",88,3,15000),carrier("CARRIER-D",75,10,1000)]});
test("quality-cost frontier preserves tradeoffs and rejects cheap poor quality",()=>{
 const r=reviewCarrierQualityCost(comparison());
 assert.deepEqual(r.non_dominated_documentary_candidates,["CARRIER-A","CARRIER-B"]);
 assert.ok(r.rows[3].blockers.includes("answer_rate_below_target"));
 assert.equal(r.carrier_selected,false);
 assert.equal(r.routing_change_authorized,false);
});
test("non-comparable scopes, incomplete costs and quality are excluded",()=>{
 const p=comparison();p.carriers[0].scope_reference="SCOPE-B";p.carriers[1].complete_quality_claimed=false;p.carriers[2].cost_per_comparable_minute_micro_eur=null;
 assert.deepEqual(reviewCarrierQualityCost(p).non_dominated_documentary_candidates,[]);
});
test("new operations reuse the protected review dispatcher without side effects",async()=>{
 const r=await reviewTelecomAutonomy(null,{operation:"carrier_quality_cost",input:comparison()});
 assert.equal(r.result.non_dominated_documentary_candidates.length,2);
 assert.equal(r.network_activation_authorized,false);
 assert.equal(r.payment_authorized,false);
});
