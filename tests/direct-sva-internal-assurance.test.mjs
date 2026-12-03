import test from "node:test";
import assert from "node:assert/strict";
import {reviewDirectSvaInternalAssurance,DIRECT_SVA_INTERNAL_EVIDENCE} from "../backend/src/direct-sva-internal-assurance.mjs";
const input=(overrides={})=>({business_unit:"direct_sva",as_of:"2026-12-03",policy:{max_evidence_age_days:30,warn_usage_bps:8000,critical_usage_bps:9500},...overrides});
const proof=(overrides={})=>({reference:"review-record",result:"pass",reviewer:"internal",checked_on:"2026-12-01",...overrides});
const metric=(key,used,limit,overrides={})=>({key,used,limit,reference:"usage-record",scope_reference:"account-scope",unit:"count",observed_on:"2026-12-03",...overrides});
const partner=(key,status,overrides={})=>({key,status,reference:"communication-record",last_contact_on:"2026-11-25",review_on:"2026-12-03",mailbox_checked_on:"2026-12-03",...overrides});
test("internal readiness cannot approve a launch even with all documents",()=>{
 const r=reviewDirectSvaInternalAssurance(input({evidence:Object.fromEntries(DIRECT_SVA_INTERNAL_EVIDENCE.map(x=>[x.key,proof()]))}));
 assert.equal(r.all_internal_checks_documented,true);
 assert.equal(r.documented_count,10);
 assert.equal(r.activation_authorized,false);
 assert.equal(r.payout_authorized,false);
 assert.equal(r.evidence_independently_authenticated,false);
});
test("stale, expired, failed and partial evidence remain open",()=>{
 const r=reviewDirectSvaInternalAssurance(input({evidence:{tenant_access:proof({checked_on:"2026-10-01"}),restore_drill:proof({result:"fail"}),secret_management:proof({valid_until:"2026-12-02"}),privacy_review:proof({result:"partial"})}}));
 assert.equal(r.controls.find(x=>x.key==="tenant_access").status,"stale");
 assert.equal(r.controls.find(x=>x.key==="restore_drill").status,"failed");
 assert.equal(r.controls.find(x=>x.key==="secret_management").status,"stale");
 assert.equal(r.controls.find(x=>x.key==="privacy_review").status,"partial");
 assert.equal(r.documented_count,0);
});
test("budget monitoring distinguishes unknown, stale, warning, critical and zero limits",()=>{
 const r=reviewDirectSvaInternalAssurance(input({metrics:[metric("unknown-cost",null,100),metric("old-data",95,100,{observed_on:"2026-10-01"}),metric("email-warning",80,100),metric("email-critical",95,100),metric("zero-budget",1,0),metric("normal-usage",5,100)]}));
 assert.deepEqual(r.usage.map(x=>x.status),["unknown","stale","warning","critical","critical","below_threshold"]);
 assert.equal(r.usage[2].usage_bps,8000);
 assert.equal(r.usage[4].usage_bps,null);
});
test("partner followup requires same-day mailbox review and never sends messages",()=>{
 const r=reviewDirectSvaInternalAssurance(input({partners:[partner("candidate-a","awaiting_reply"),partner("candidate-b","reply_received"),partner("candidate-c","scheduled"),partner("candidate-d","do_not_contact"),partner("candidate-e","awaiting_reply",{mailbox_checked_on:"2026-12-02"})]}));
 assert.deepEqual(r.followups.map(x=>x.action),["draft_review_only","no_followup","no_followup","no_followup","refresh_mailbox"]);
 assert.equal(r.external_message_authorized,false);
});
test("invalid dates, duplicate metrics and malformed evidence fail closed",()=>{
 assert.throws(()=>reviewDirectSvaInternalAssurance(input({as_of:"2026-02-31"})),/DATE/);
 assert.throws(()=>reviewDirectSvaInternalAssurance(input({metrics:[metric("same-key",1,3),metric("same-key",1,3)]})),/METRIC/);
 assert.throws(()=>reviewDirectSvaInternalAssurance(input({evidence:{tenant_access:proof({checked_on:"2026-12-04"})}})),/EVIDENCE_DATE/);
 assert.throws(()=>reviewDirectSvaInternalAssurance(input({metrics:[metric("negative-cost",-1,3)]})),/METRIC_VALUE/);
});
