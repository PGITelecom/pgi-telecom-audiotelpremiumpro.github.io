import test from "node:test";
import assert from "node:assert/strict";
import {collectAutonomousTraffic,coordinateAutonomousAxes,mergeAutonomousJournal,autonomousAxesLines} from "../backend/src/autonomous-competitive-operations.mjs";

const date="2026-11-30";
const revenue={schema_version:"pgi-daily-revenue-assurance/1",status:"documentary_scope_only",business_unit:"audiotel_platform",currency:"EUR",from_utc:"2026-11-29T19:00:00Z",to_utc:"2026-11-30T19:00:00Z",scoped_calls:40,evaluable_calls:40,alerts:[]};
const record={total:180,buckets:Array.from({length:15},(_,i)=>({bucket:i,n:i===14?40:10})),comparable_tenants:2,decline_candidates:1};
const mock=(r=record)=>({readSql:{unsafe:async(q,p)=>{assert.ok(q.includes("LIMIT 10001"));assert.equal(p[0],"2026-11-15T19:00:00.000Z");assert.equal(p[1],"2026-11-30T19:00:00.000Z");return [r];}}});
test("recorded traffic uses fixed bounded window, exact buckets, no tenant data",async()=>{
 const r=await collectAutonomousTraffic(mock(),revenue);assert.equal(r.status,"recorded_history_only");assert.equal(r.baseline_usable,true);assert.equal(r.unusual_volume_review,true);assert.equal(r.decline_candidates,1);assert.equal(r.fraud_confirmed,false);assert.equal(r.churn_probability,null);assert.equal(r.external_completeness_verified,false);
});
test("truncated, duplicated or mismatched traffic is not used",async()=>{
 for(const r of [{...record,total:10001},{...record,buckets:[...record.buckets.slice(0,14),record.buckets[0]]},{...record,total:181},{...record,decline_candidates:3}])assert.equal((await collectAutonomousTraffic(mock(r),revenue)).status,"unavailable");
 assert.equal((await collectAutonomousTraffic(mock(),{...revenue,scoped_calls:39})).reason,"snapshot_mismatch");
 assert.equal((await collectAutonomousTraffic({},revenue)).status,"unavailable");
});
test("empty or incomplete recorded history cannot establish fraud or retention safety",async()=>{
 const r=await collectAutonomousTraffic(mock({total:0,buckets:[],comparable_tenants:0,decline_candidates:0}),{...revenue,scoped_calls:0});
 assert.equal(r.status,"no_recorded_history");assert.equal(r.baseline_usable,false);
});
test("all axes classified and missing sources never imply autonomous execution",()=>{
 const r=coordinateAutonomousAxes({date});
 assert.equal(r.rows.length,15);assert.equal(r.coverage.automatic_recorded_or_partial,0);assert.equal(r.external_execution_authorized,false);
 assert.equal(r.rows.find(x=>x.axis==="cash").status,"waiting_external_evidence");
});
test("internal signals activate recorded observations, not external operations",async()=>{
 const traffic=await collectAutonomousTraffic(mock(),revenue);
 const r=coordinateAutonomousAxes({date,revenue,traffic,snapshot:{service:{critical_open:1,first_response_overdue:0,resolution_overdue:0},system:{calls_total:50,calls_connected:40}},exceptions:{available:true,data:{overdue_candidates:[],expiry_and_review_counts:{disputed_settlements:0,incomplete_settlements:0}}},wholesale:{available:true,data:{logical_routes:[{active_carrier:"A",active_connection_state:"active"}]}}});
 assert.equal(r.coverage.automatic_recorded_or_partial,8);assert.ok(r.tasks.some(x=>x.code==="unusual_volume_review"));assert.ok(r.tasks.some(x=>x.code==="traffic_decline_review"));assert.ok(r.tasks.some(x=>x.code==="standby_review"));assert.ok(r.tasks.some(x=>x.code==="support_priority_review"));assert.equal(r.external_execution_authorized,false);
});
test("journal merges deterministically into existing deduplicated persistence",()=>{
 const old={schema_version:"pgi-intelligence-daily/1",date,journal:[],tasks:[],status:"no_signal_in_supplied_snapshots"};
 const a=coordinateAutonomousAxes({date}),r=mergeAutonomousJournal(old,a);
 assert.equal(r.status,"partial");assert.equal(r.journal.length,15);assert.equal(r.review_reference,mergeAutonomousJournal(old,a).review_reference);assert.ok(r.tasks.length<=50);assert.equal(old.tasks.length,0);assert.equal(mergeAutonomousJournal(old,{...a,date:"2026-11-29"}),old);assert.ok(autonomousAxesLines(a).join(" ").includes("0/15"));
});
