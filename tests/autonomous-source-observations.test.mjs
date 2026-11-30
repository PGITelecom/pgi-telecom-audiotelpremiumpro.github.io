import test from "node:test";
import assert from "node:assert/strict";
import {PUBLIC_SOURCES,collectPublicWatch,comparePublicWatch,collectRecoveryObservation,sourceObservations,economicObservation,compareRecordedEconomics,compareActionRecurrence,attachAutonomyObservations} from "../backend/src/autonomous-source-observations.mjs";
import {collectHubSpotCommercialObservation} from "../backend/src/hubspot-crm.mjs";
import {coordinateAutonomousAxes} from "../backend/src/autonomous-competitive-operations.mjs";

test("public watch uses fixed URLs, no redirect, no authorization and bounded response",async()=>{
 const visited=[];
 const r=await collectPublicWatch(async(url,options)=>{
  visited.push(url);assert.equal(options.method,"GET");assert.equal(options.redirect,"error");assert.equal(options.headers.Authorization,undefined);
  if(url===PUBLIC_SOURCES.cnil)return new Response("a".repeat(2000001),{headers:{"Content-Type":"text/html"}});
  if(url===PUBLIC_SOURCES.acpr)return new Response("blocked",{status:403});
  return new Response("<html>Document</html>",{headers:{"Content-Type":"text/html"}});
 });
 assert.equal(visited.length,7);assert.equal(new Set(visited).size,7);assert.match(r.arcep,/^[a-f0-9]{64}$/);assert.equal(r.cnil,null);assert.equal(r.acpr,null);
 const delta=comparePublicWatch(r,{arcep:"a".repeat(64),af2m:r.af2m},["arcep","af2m","cnil","acpr"]);
 assert.equal(delta.available,2);assert.deepEqual(delta.changed,["arcep"]);assert.deepEqual(delta.baseline_missing,[]);
});
test("CRM query uses existing owner and pipeline filters and returns only aggregate count",async()=>{
 const r=await collectHubSpotCommercialObservation({token:"fixture",fetchImpl:async(url,options)=>{
  assert.match(url,/\/crm\/v3\/objects\/deals\/search$/);assert.equal(options.method,"POST");
  const b=JSON.parse(options.body);assert.equal(b.limit,1);assert.deepEqual(b.properties,["dealstage"]);assert.deepEqual(b.filterGroups[0].filters.map(f=>f.propertyName),["pipeline","hubspot_owner_id"]);
  return new Response(JSON.stringify({total:12,results:[{id:"not-returned"}]}));
 }});
 assert.deepEqual(r,{status:"recorded_crm_scope",deal_count:12,acquisition_cost_verified:false,conversion_probability:null});
});
test("existing recorded restoration drill remains partial and stale or failed evidence alerts",async()=>{
 const fixture=r=>({sql:{begin:async(mode,fn)=>{assert.equal(mode,"read only");return fn({unsafe:async q=>q.startsWith("SET LOCAL")?[]:[r]});}}});
 const now=new Date("2026-11-30T19:00:00Z");
 const good=await collectRecoveryObservation(fixture({status:"passed",age_seconds:"3600",observed_rpo_seconds:120,observed_rto_seconds:20}),now);
 assert.equal(good.review_required,false);assert.equal(good.independent_recovery_verified,false);
 const stale=await collectRecoveryObservation(fixture({status:"passed",age_seconds:"3000000",observed_rpo_seconds:120,observed_rto_seconds:20}),now);
 assert.equal(stale.review_required,true);assert.equal((await collectRecoveryObservation(fixture({status:"failed",age_seconds:"3600"}),now)).review_required,true);
 assert.equal(await collectRecoveryObservation({},now),null);
});
test("all seven supplemental axes accept partial evidence but never authorize actions",()=>{
 const ex={available:true,data:{overdue_candidates:[{}],expiry_and_review_counts:{incomplete_settlements:0,carrier_contracts_expiring:1}}};
 const sources={crm:{status:"recorded_crm_scope",deal_count:2},pages:Object.fromEntries(Object.keys(PUBLIC_SOURCES).map(k=>[k,"a".repeat(64)])),voice:{schema_version:"pgi-recorded-voice-risk/1",status:"review",groups_truncated:false,groups:[{alerts:[{}]}]},recovery:{status:"passed",review_required:false,rto_seconds:20,rpo_file_age_seconds:120}};
 const r=coordinateAutonomousAxes({date:"2026-11-30",sourceReviews:sourceObservations(sources,ex)});
 assert.equal(r.coverage.automatic_recorded_or_partial,7);
 assert.equal(r.external_execution_authorized,false);
 assert.equal(r.rows.find(x=>x.axis==="recovery").status,"automatic_partial_review");
 assert.equal(sourceObservations({},null).cash,null);
});
const base={schema_version:"pgi-daily-revenue-assurance/1",status:"documentary_scope_only",business_unit:"audiotel_platform",currency:"EUR",from_utc:"2026-11-29T19:00:00Z",to_utc:"2026-11-30T19:00:00Z",scoped_calls:40,evaluable_calls:40,alerts:[],net_contribution_ht:"1.000001"};
test("daily economic comparison is exact, includes loss days and rejects incomplete scope",()=>{
 const prev=economicObservation({...base,from_utc:"2026-11-28T19:00:00Z",to_utc:"2026-11-29T19:00:00Z",net_contribution_ht:"2.000002"});
 const now=economicObservation({...base,status:"review_required",alerts:["loss_making_calls_review"],net_contribution_ht:"-1.000001"});
 const r=compareRecordedEconomics(now,prev);
 assert.equal(r.delta_recorded_contribution_ht,"-3.000003");assert.equal(r.causal_gain_verified,false);
 assert.equal(economicObservation({...base,evaluable_calls:39}),null);
 assert.equal(economicObservation({...base,alerts:["financial_data_incomplete"]}),null);
 assert.equal(compareRecordedEconomics(now,{...prev,cutoff:"2026-11-28T19:00:00Z"}),null);
});
test("recurrent recommendations compare only equally observable sources and not imply resolution",()=>{
 const review={review_reference:"a".repeat(64),journal:[{source:"auto_profit",status:"automatic_recorded_review"},{source:"auto_fraud",status:"waiting_evidence"}],tasks:[{source:"auto_profit",code:"same"}]};
 const prior={coverage:[{source:"auto_profit",status:"automatic_recorded_review"},{source:"auto_fraud",status:"automatic_recorded_review"}],tasks:[{source:"auto_profit",code:"same"},{source:"auto_profit",code:"gone"},{source:"auto_fraud",code:"unknown"}]};
 assert.deepEqual(compareActionRecurrence(review,prior),{persistent:1,not_reobserved:1,comparable_sources:1,resolution_verified:false});
 const a=attachAutonomyObservations(review,{prior,pages:{arcep:"a".repeat(64),unknown:"b".repeat(64)}},base);
 assert.equal(a.autonomy_observations.fingerprints.unknown,undefined);assert.notEqual(a.review_reference,review.review_reference);assert.equal(a.autonomy_metrics.economics,null);
});
