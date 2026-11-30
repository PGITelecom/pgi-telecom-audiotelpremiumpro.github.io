import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {singleFlightWorker} from "../backend/src/workers.mjs";
import {canResolveVoiceIncident} from "../backend/src/voice-incident-evidence.mjs";
import {assessOperationalSlo} from "../backend/src/slo-assurance.mjs";
const now=new Date("2026-11-30T14:10:00Z");
const last="2026-11-30T12:15:00Z";
const row={latest_completed_bucket:"2026-11-30T13:00:00Z",calls_total:"20",calls_connected:"18",quality_samples:10,network_affected_calls:1,pdd_samples:10,high_pdd_calls:1,sip_5xx_calls:1};
test("local worker ticks never overlap, then resume normally",async()=>{
 let runs=0,skips=0,release;
 const pending=new Promise(resolve=>{release=resolve;});
 const tick=singleFlightWorker(async()=>{runs++;await pending;return runs;},()=>skips++);
 const first=tick();
 await tick();await tick();
 assert.equal(runs,1);assert.equal(skips,2);
 release();assert.equal(await first,1);assert.equal(await tick(),2);
});
test("worker guard releases on failure",async()=>{
 let runs=0;
 const tick=singleFlightWorker(async()=>{if(++runs===1)throw Error("synthetic");return "ok";});
 await assert.rejects(tick(),/synthetic/);
 assert.equal(await tick(),"ok");
});
test("fresh complete observed recovery respects existing thresholds",()=>{
 for(const type of ["connection_low","network_degraded","pdd_high","sip_5xx_high"])assert.equal(canResolveVoiceIncident(type,row,last,now),true,type);
 assert.equal(canResolveVoiceIncident("connection_low",{...row,calls_connected:14},last,now),false);
 assert.equal(canResolveVoiceIncident("sip_5xx_high",{...row,sip_5xx_calls:2},last,now),false);
});
test("silence, stale or incomplete buckets, malformed counts never close an incident",()=>{
 const bad=[{}, {...row,calls_total:0,calls_connected:0},{...row,calls_total:19,calls_connected:18},{...row,calls_connected:null},{...row,calls_connected:21},{...row,latest_completed_bucket:"2026-11-30T12:00:00Z"},{...row,latest_completed_bucket:"2026-11-30T14:00:00Z"}];
 for(const r of bad)assert.equal(canResolveVoiceIncident("connection_low",r,last,now),false);
 assert.equal(canResolveVoiceIncident("connection_low",row,null,now),false);
 assert.equal(canResolveVoiceIncident("unrecognized",row,last,now),false);
});
test("unknown SLO metrics cannot appear as healthy or measured zero",()=>{
 const r=assessOperationalSlo({});
 assert.equal(r.state,"burning");assert.equal(r.score,0);
 assert.equal(r.evidence_complete,false);assert.equal(r.unknown_objectives.length,6);
 assert.ok(r.objectives.every(o=>o.pass===null));
 const valid={cdr_lag_seconds:"20",queue_oldest_seconds:5,queue_dead_lettered:0,service_critical:0,resolution_overdue:0,regions_total:2,regions_ready:2};
 assert.equal(assessOperationalSlo(valid).state,"healthy");
 for(const x of [null,"",false,-1,NaN])assert.equal(assessOperationalSlo({...valid,cdr_lag_seconds:x}).evidence_complete,false);
 assert.equal(assessOperationalSlo({...valid,regions_ready:3}).evidence_complete,false);
 assert.equal(assessOperationalSlo({...valid,service_critical:1,cdr_lag_seconds:null}).state,"critical");
});
test("scanner does not expire an incident merely because the data stopped arriving",()=>{
 const src=readFileSync(new URL("../backend/src/store-postgres.mjs",import.meta.url),"utf8");
 const scan=src.slice(src.indexOf("async scanVoiceIncidents(){"),src.indexOf("async listCalls(",src.indexOf("async scanVoiceIncidents(){")));
 assert.ok(scan.includes("canResolveVoiceIncident("));
 assert.ok(scan.includes("latest_completed_bucket"));
 assert.ok(scan.includes("AND state='open' AND last_detected_at=$2::timestamptz RETURNING id"));
 assert.ok(!scan.includes("last_detected_at<now()-interval"));
});
