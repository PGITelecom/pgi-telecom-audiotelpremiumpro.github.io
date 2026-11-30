import test from "node:test";
import assert from "node:assert/strict";
import {persistIntelligenceReview} from "../backend/src/intelligence-journal.mjs";
import {coordinateDailyIntelligence} from "../backend/src/intelligence-engine.mjs";
const review=coordinateDailyIntelligence({date:"2026-11-30"});
test("journal serializes repeated review and minimizes stored details",async()=>{
 const entries=[],queries=[];
 const store={sql:{begin:async fn=>fn({unsafe:async(q,p)=>{
  queries.push(q);
  if(q.includes("pg_try_advisory"))return [{acquired:true}];
  if(q.startsWith("SELECT id"))return entries.filter(e=>e.review_reference===p[3]).map(()=>({id:1}));
  if(q.startsWith("INSERT INTO audit_log")){entries.push(JSON.parse(p[3]));return [{id:1}];}
  throw Error("unexpected query");
 }})}};
 assert.deepEqual(await persistIntelligenceReview(store,review),{status:"recorded",persisted:true});
 assert.deepEqual(await persistIntelligenceReview(store,review),{status:"already_recorded",persisted:true});
 assert.equal(entries.length,1);assert.ok(entries[0].tasks.every(x=>!("detail" in x)));
 assert.ok(queries.every(q=>q.startsWith("SELECT")||q.startsWith("INSERT INTO audit_log")));
});
test("busy, unavailable and malformed evidence are not reported as persisted",async()=>{
 assert.deepEqual(await persistIntelligenceReview({},review),{status:"unavailable",persisted:false});
 assert.deepEqual(await persistIntelligenceReview({sql:{begin:async fn=>fn({unsafe:async()=>[{acquired:false}]})}},review),{status:"busy",persisted:false});
 assert.deepEqual(await persistIntelligenceReview({sql:{begin:async()=>{throw Error("unavailable");}}},review),{status:"unavailable",persisted:false});
 assert.deepEqual(await persistIntelligenceReview({sql:{begin:async()=>{throw Error("unexpected");}}},{...review,review_reference:"invalid"}),{status:"invalid_review",persisted:false});
});
