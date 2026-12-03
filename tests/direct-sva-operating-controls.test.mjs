import test from "node:test";
import assert from "node:assert/strict";
import {forecastDirectSvaLiquidity,compareDirectSvaCdrEvidence} from "../backend/src/direct-sva-operating-controls.mjs";
const own={bucket:"own",basis:"contractual",evidence_reference:"synthetic-proof"};
const third={...own,bucket:"third_party"};
const ev=(id,due_on,direction,amount_minor,scope=own)=>({id,due_on,direction,amount_minor,...scope});
const cash=(events=[],overrides={})=>({business_unit:"direct_sva",currency:"EUR",as_of:"2026-12-03",balance_reference:"synthetic-balance",opening_own_cash_minor:10000,opening_third_party_cash_minor:100000,minimum_own_reserve_minor:5000,stress_delay_days:14,stress_own_receipt_bps:8000,complete_cash_schedule_claimed:false,events,...overrides});
test("13-week liquidity keeps publisher funds separate and measures delayed receipts",()=>{
 const r=forecastDirectSvaLiquidity(cash([ev("receipt","2026-12-04","in",20000),ev("expense","2026-12-10","out",18000)]));
 assert.equal(r.base.weeks.length,13);
 assert.equal(r.base.additional_own_funding_minor,0);
 assert.equal(r.stress.additional_own_funding_minor,13000);
 assert.equal(r.stress.first_own_reserve_breach,"2026-12-10");
 assert.equal(r.stress.weeks[0].third_party_closing_minor,100000);
 assert.equal(r.third_party_spendable_by_pgi,false);
 assert.equal(r.payout_authorized,false);
});
test("liquidity checks intraday outflow before receipt and independent third-party shortfall",()=>{
 const r=forecastDirectSvaLiquidity(cash([ev("own-in","2026-12-03","in",10000),ev("own-out","2026-12-03","out",10000),ev("third-out","2026-12-03","out",120000,third)]));
 assert.equal(r.base.additional_own_funding_minor,5000);
 assert.equal(r.base.third_party_shortfall_minor,20000);
 assert.equal(r.base.first_third_party_shortfall,"2026-12-03");
 assert.equal(r.base.weeks[0].own_closing_minor,10000);
});
test("cash review rejects duplicated, past-due, negative or malformed inputs",()=>{
 assert.throws(()=>forecastDirectSvaLiquidity(cash([ev("same","2026-12-04","in",2),ev("same","2026-12-05","out",2)])),/EVENT/);
 assert.throws(()=>forecastDirectSvaLiquidity(cash([ev("past","2026-12-02","in",2)])),/PAST_DUE/);
 assert.throws(()=>forecastDirectSvaLiquidity(cash([],{as_of:"2026-02-31"})),/DATE/);
 assert.throws(()=>forecastDirectSvaLiquidity(cash([ev("bad","2026-12-04","in",-1)])),/AMOUNT/);
});
test("cash review identifies deferred receipts outside forecast horizon",()=>{
 const r=forecastDirectSvaLiquidity(cash([ev("late","2027-03-01","in",10000)]));
 assert.equal(r.base.own_receipts_outside_horizon_minor,0);
 assert.equal(r.stress.own_receipts_outside_horizon_minor,8000);
 assert.equal(r.coverage_claimed,false);
});
const row=(cdr_reference,upstream_net_minor=100,pgi_margin_minor=30,called_number="+33890000000")=>({cdr_reference,called_number,billable_seconds:60,upstream_net_minor,pgi_margin_minor,publisher_due_minor:upstream_net_minor-pgi_margin_minor});
const statement=(rows,statement_reference)=>({currency:"EUR",operator_reference:"synthetic-operator",statement_reference,period:"2026-11",rows});
const cdr=(a,b)=>({business_unit:"direct_sva",currency:"EUR",expected_source_reference:"source-expected",reported_source_reference:"source-reported",expected:statement(a,"expected-statement"),reported:statement(b,"reported-statement")});
test("CDR review exposes missing and extra records plus allocation differences without netting",()=>{
 const r=compareDirectSvaCdrEvidence(cdr([row("call-001"),row("call-002"),row("call-003")],[row("call-001",100,20),row("call-003",80,20),row("call-004",25,5)]));
 assert.equal(r.possible_shortfall_minor,120);
 assert.equal(r.possible_overage_minor,25);
 assert.equal(r.issues.length,4);
 assert.equal(r.issues[0].delta_pgi_minor,-10);
 assert.equal(r.claim_verified,false);assert.equal(r.fraud_confirmed,false);
});
test("CDR review refuses invalid duplicate source rows and flags number mismatch separately",()=>{
 const invalid=compareDirectSvaCdrEvidence(cdr([row("call-001"),row("call-001")],[row("call-001")]));
 assert.equal(invalid.status,"invalid_source_rows");
 assert.equal(invalid.possible_shortfall_minor,null);
 const r=compareDirectSvaCdrEvidence(cdr([row("call-001")],[row("call-001",10,2,"+33890000001")]));
 assert.equal(r.noncomparable_count,1);
 assert.equal(r.possible_shortfall_minor,0);
 assert.equal(r.issues[0].code,"NUMBER_MISMATCH");
 assert.equal(r.activation_authorized,false);
});
test("CDR review refuses identical evidence references and incompatible periods",()=>{
 const a=cdr([row("call-001")],[row("call-001")]);a.reported_source_reference=a.expected_source_reference;
 assert.throws(()=>compareDirectSvaCdrEvidence(a),/DISTINCT_SOURCES/);
 const b=cdr([row("call-001")],[row("call-001")]);b.reported.period="2026-10";
 assert.throws(()=>compareDirectSvaCdrEvidence(b),/NONCOMPARABLE_SCOPE/);
});
