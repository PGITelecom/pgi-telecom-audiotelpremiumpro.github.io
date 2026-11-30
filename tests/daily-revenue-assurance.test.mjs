import test from "node:test";
import assert from "node:assert/strict";
import {dailyAssuranceWindow,collectDailyRevenueAssurance,revenueAssuranceLines} from "../backend/src/daily-revenue-assurance.mjs";
import {buildDailyReportText} from "../backend/src/daily-report.mjs";
import {CALL_ECONOMICS_SQL} from "../backend/src/call-economics.mjs";
const now=new Date("2026-11-30T19:00:00Z");
const overview={evaluable_calls:3,missing_allocations:1,multiple_allocations:1,negative_contribution_calls:1,gross_negative_contribution_ht:"0.080000",gross_positive_contribution_ht:"0.180000",net_contribution_ht:"0.100000"};
const empty={evaluable_calls:0,missing_allocations:0,multiple_allocations:0,negative_contribution_calls:0,gross_negative_contribution_ht:null,gross_positive_contribution_ht:null,net_contribution_ht:null};
const row=(o=overview)=>({scoped_calls:6,total_groups:101,groups:[],overview:o});
const store=(fn)=>({sql:{unsafe:async(sql,args)=>{assert.equal(sql,CALL_ECONOMICS_SQL);return [await fn(args)];}}});
test("daily cutoff is stable across 20h and 21h Paris winter and summer",()=>{
 assert.deepEqual(dailyAssuranceWindow(now),{from_utc:"2026-11-29T19:00:00Z",to_utc:"2026-11-30T19:00:00Z"});
 assert.deepEqual(dailyAssuranceWindow(now),dailyAssuranceWindow(new Date("2026-11-30T20:12:34Z")));
 assert.deepEqual(dailyAssuranceWindow(new Date("2026-07-01T18:05:00Z")),dailyAssuranceWindow(new Date("2026-07-01T19:04:00Z")));
 assert.throws(()=>dailyAssuranceWindow(new Date("2026-11-30T17:00:00Z")),/OUTSIDE_REPORT_WINDOW/);
});
test("gross losses are not hidden by positive contribution or truncated group display",async()=>{
 const r=await collectDailyRevenueAssurance(store(()=>row()),now);
 assert.equal(r.status,"review_required");
 assert.equal(r.gross_negative_contribution_ht,"0.080000");
 assert.equal(r.net_contribution_ht,"0.100000");
 assert.equal(r.other_unevaluable_calls,1);
 assert.equal(r.query_count,1);
 assert.equal(r.payment_authorized,false);
 assert.equal(r.profit_verified,false);
 assert.ok(r.alerts.includes("duplicate_allocation_review"));
 assert.match(revenueAssuranceLines(r).join("\n"),/0\.080000 EUR HT/);
 assert.match(buildDailyReportText("2026-11-30",{revenue_assurance:r}),/Appels à contribution négative : 1/);
 assert.match(buildDailyReportText("2026-11-30",{}),/Tickets créés : N\/D/);
});
test("empty, malformed and inaccessible sources never certify profitability",async()=>{
 const r=await collectDailyRevenueAssurance(store(()=>({scoped_calls:0,total_groups:0,groups:[],overview:empty})),now);
 assert.equal(r.status,"no_recorded_connected_calls");
 assert.equal(r.net_contribution_ht,null);
 assert.equal(r.gross_negative_contribution_ht,null);
 const invalid=await collectDailyRevenueAssurance(store(()=>row({...overview,net_contribution_ht:"1.000000"})),now);
 assert.equal(invalid.status,"unavailable");
 assert.equal(invalid.net_contribution_ht,null);
 assert.equal((await collectDailyRevenueAssurance({},now)).status,"unavailable");
 assert.match(revenueAssuranceLines(invalid).join("\n"),/données indisponibles/);
});
test("oversized day splits into exactly four disjoint six hour intervals",async()=>{
 const queries=[];
 const r=await collectDailyRevenueAssurance(store(args=>{queries.push(args);return queries.length===1?{scoped_calls:10001,total_groups:1,groups:[]}:row();}),now);
 assert.equal(r.query_count,5);
 assert.equal(r.scoped_calls,24);
 assert.equal(r.net_contribution_ht,"0.400000");
 assert.equal(r.gross_negative_contribution_ht,"0.320000");
 for(let i=2;i<queries.length;i++)assert.equal(queries[i-1][1],queries[i][0]);
 assert.equal(queries[1][0],queries[0][0]);
 assert.equal(queries.at(-1)[1],queries[0][1]);
});
test("a failed sub-window never produces a misleading partial total or unlimited retries",async()=>{
 let reads=0;
 const r=await collectDailyRevenueAssurance(store(()=>++reads===2?row():{scoped_calls:10001,total_groups:1,groups:[]}),now);
 assert.equal(r.status,"unavailable");
 assert.equal(r.reason,"volume_limit_reached");
 assert.equal(r.net_contribution_ht,null);
 assert.equal(reads,3);
});
test("SQL calculates aggregate overview independently of top one hundred groups",()=>{
 assert.match(CALL_ECONOMICS_SQL,/sum\(-contribution\) FILTER\(WHERE contribution<0\)/);
 assert.match(CALL_ECONOMICS_SQL,/FROM evaluated\) AS overview/);
 assert.match(CALL_ECONOMICS_SQL,/LIMIT 10001/);
});
