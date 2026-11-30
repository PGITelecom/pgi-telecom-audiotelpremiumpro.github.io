import test from "node:test";
import assert from "node:assert/strict";
import {reviewSvaTariffEvidence} from "../telephony/prelaunch-not-active/mgit-evidence.mjs";
const valid=()=>({business_unit:"audiotel_platform",number:"+33890123456",tariff_reference:"TARIFF-001",announced_tariff_reference:"TARIFF-001",unit:"per_minute",announced_unit:"per_minute",amount_ttc_micro_eur:800000,announced_amount_ttc_micro_eur:800000,trace_reference:"TRACE-001",mgit_start_ms:1000,mgit_end_ms:9000,first_billable_ms:9000,caller_heard_complete:true,carrier_free_period_confirmed:true});
test("consistent tariff evidence does not authorize billing or actual MGIT",()=>{
 const r=reviewSvaTariffEvidence(valid());
 assert.equal(r.documentary_consistency,true);
 assert.equal(r.actual_mgit_acceptance_verified,false);
 assert.equal(r.billing_authorized,false);
});
test("early billing, wrong rate, missing free-period proof cannot pass",()=>{
 const r=reviewSvaTariffEvidence({...valid(),first_billable_ms:8999,announced_amount_ttc_micro_eur:900000,carrier_free_period_confirmed:false});
 assert.equal(r.documentary_consistency,false);
 for(const code of ["billing_before_announcement_end","announced_price_mismatch","free_announcement_period_not_confirmed"])assert.ok(r.blockers.includes(code));
});
test("missing trace and unit mismatch remain blocked; never accept caller data",()=>{
 const r=reviewSvaTariffEvidence({...valid(),trace_reference:null,announced_unit:"per_call"});
 assert.ok(r.blockers.includes("carrier_call_trace_missing"));
 assert.ok(r.blockers.includes("billing_unit_mismatch"));
 assert.throws(()=>reviewSvaTariffEvidence({...valid(),caller:"private"}),{code:"SVA_MGIT_INPUT"});
});
