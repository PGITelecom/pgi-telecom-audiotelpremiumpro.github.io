import test from "node:test";
import assert from "node:assert/strict";
import {assessOperationalRisk} from "../backend/src/risk-engine.mjs";
const valid=()=>({calls_7d:100,failed_7d:0,expected_7d:100,variance_7d:0,calls_last_hour:1,avg_hourly_7d:1,service_critical:0,regulatory_blocking:0,queue_dead_lettered:0});
test("missing metrics are not a healthy telecom risk assessment",()=>{
 const r=assessOperationalRisk({});
 assert.notEqual(r.level,"healthy");
 assert.equal(r.data_quality.complete,false);
 assert.equal(r.data_quality.missing_or_invalid.length,9);
});
test("explicit valid zero values differ from absent, blank and invalid evidence",()=>{
 assert.equal(assessOperationalRisk(valid()).data_quality.complete,true);
 for(const x of [null,"",false,NaN,Infinity,-1]){
  const r=assessOperationalRisk({...valid(),calls_7d:x});
  assert.equal(r.data_quality.complete,false);
  assert.notEqual(r.level,"healthy");
 }
});
test("operator variance without an expected baseline and impossible call counts require review",()=>{
 const r=assessOperationalRisk({...valid(),expected_7d:0,variance_7d:1,failed_7d:101});
 assert.equal(r.data_quality.complete,false);
 assert.ok(r.signals.some(x=>x.code==="UNEXPLAINED_FINANCIAL_VARIANCE"));
 assert.ok(r.signals.some(x=>x.code==="RISK_DATA_INCOMPLETE"));
 assert.equal(r.mutates_state,false);
});
