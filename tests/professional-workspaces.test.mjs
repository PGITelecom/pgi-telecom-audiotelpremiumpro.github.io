import test from "node:test";
import assert from "node:assert/strict";
import {utcMonth,monthMetrics,permitted,identity,payoutCalendar,customerSignals,advice,csvReport} from "../assets/client-professional-model.js";
import {executiveMetrics} from "../assets/executive-workspace.js";
import {publicExecutiveJournal,executiveWorkspace,trackedExecutiveJob,recordExecutiveJob} from "../backend/src/executive-workspace.mjs";
const range=utcMonth("2026-11-30T19:00:00Z");
const fixture={user:{id:"u1",permissions:["finance.read","routing.read","incidents.read"]},tenant:{id:5,default_currency:"EUR"},range:{from:range.from,to:range.to},metric_ranges:Object.fromEntries(["calls","minutes","revenue","payout"].map(k=>[k,{from:range.from,to:range.to}])),financial_by_currency:[{currency:"EUR",calls_total:100,calls_connected:75,calls_abandoned:25,billable_seconds:12000,generated_revenue_ttc:200},{currency:"USD",calls_total:20,calls_connected:10,calls_abandoned:10,billable_seconds:600,generated_revenue_ttc:100}],metric_net_payout_by_currency:[{currency:"EUR",net_payout_ht:50},{currency:"USD",net_payout_ht:20}]};
test("month report uses exact UTC period, distinct currency and complete metric ranges",()=>{
 assert.equal(range.from,"2026-11-01T00:00:00.000Z");assert.equal(range.days,30);
 const m=monthMetrics(fixture,range);assert.equal(m.calls,120);assert.equal(m.revenue,200);assert.equal(m.payout,50);assert.equal(m.minutes,210);
 assert.equal(monthMetrics({...fixture,range:{...fixture.range,from:"2026-11-02T00:00:00Z"}},range),null);
 assert.equal(monthMetrics({...fixture,metric_ranges:{...fixture.metric_ranges,payout:{from:"2026-11-02T00:00:00Z"}}},range),null);
 assert.equal(monthMetrics({...fixture,metric_net_payout_by_currency:[]},range).payout,null);
 assert.equal(identity(fixture),"5:u1");assert.notEqual(identity({...fixture,user:{id:"u2"}}),identity(fixture));
 assert.match(advice(m),/abandonnés/);
});
test("restricted financial information is excluded from summary, report and calendar",()=>{
 const restricted={...fixture,user:{id:"u1",permissions:["overview.read"]},settlements:[{status:"payable",payment_due_date:"2026-12-01",net_payout_ht:50,currency:"EUR"}]};
 const m=monthMetrics(restricted,range);assert.equal(m.finance,false);assert.equal(m.revenue,null);assert.equal(m.payout,null);assert.doesNotMatch(csvReport(m),/Montant service TTC|Net HT/);
 assert.equal(payoutCalendar(restricted),null);assert.equal(permitted(restricted,"finance.read"),false);
 assert.deepEqual(customerSignals({...restricted,operational_alerts:[{title:"hidden"}],portability_requests:[{status:"awaiting_documents"}]}),[]);
});
test("calendar only uses recorded due dates and amounts, with no paid or disputed rows",()=>{
 const m=payoutCalendar({...fixture,settlements:[{status:"paid",payment_due_date:"2026-12-01",net_payout_ht:100,currency:"EUR"},{status:"payable",payment_due_date:"2026-12-02",net_payout_ht:50,currency:"EUR"},{status:"disputed",payment_due_date:"2026-12-03",net_payout_ht:50,currency:"EUR"},{status:"payable",payment_due_date:"2026-12-03",net_payout_ht:null,currency:"EUR"}]});
 assert.deepEqual(m,[{date:"2026-12-02",currency:"EUR",net:50,status:"payable"}]);
});
test("executive journal exposes only whitelisted codes and sorts priorities",()=>{
 const row={entity_id:"2026-11-30",occurred_at:"2026-11-30T19:00:00Z",details:{schema_version:"pgi-intelligence-journal/1",status:"partial",coverage:[{source:"auto_cash",status:"waiting_external_evidence",secret:"not shared"}],tasks:[{source:"auto_cash",code:"qualified_source_required",priority:"high",reference:"private"},{source:"revenue",code:"duplicate_allocations",priority:"critical",detail:"private"},{source:"invalid html <script>",code:"bad",priority:"high"}],autonomy_observations:{private:"not shared"}}};
 const x=publicExecutiveJournal(row);assert.equal(x.tasks.length,2);assert.equal(x.tasks[0].priority,"critical");assert.doesNotMatch(JSON.stringify(x),/private|not shared|script/);assert.equal(x.external_evidence_verified,false);
});
test("missing executive evidence remains unavailable and financial totals are not fabricated",async()=>{
 const x=await executiveWorkspace({},new Date("2026-11-30T19:00:00Z"));assert.equal(x.journal,null);assert.equal(x.operations,null);assert.equal(x.bank_balance,null);assert.equal(x.execution_evidence.accounting_last_success_at,null);
 const m=executiveMetrics({fresh:true,metrics:{ca:100,margin:20,mixedCurrency:true},currency:"EUR"},x);
 assert.equal(m.find(r=>r[0]==="ca")[2],"N/D");assert.equal(m.find(r=>r[0]==="cash")[2],"N/D");
});

test("scheduled job evidence is deduplicated and never changes the original outcome",async()=>{
 const records=new Map();let calls=0;
 const store={sql:{begin:async fn=>fn({unsafe:async(q,p)=>{
  if(q.startsWith("SET LOCAL"))return [];
  if(q.includes("pg_try_advisory"))return [{acquired:true}];
  if(q.startsWith("SELECT id"))return records.has(p[0])?[{id:1}]:[];
  if(q.startsWith("INSERT")){records.set(p[0],JSON.parse(p[1]));return [{id:1}];}
  throw Error("unexpected query");
 }})}};
 const now=new Date("2026-11-30T19:00:00Z");
 assert.equal(await recordExecutiveJob(store,"accounting","success",now),true);
 assert.equal(await recordExecutiveJob(store,"accounting","success",now),true);
 assert.equal(records.size,1);
 assert.deepEqual(await trackedExecutiveJob(store,"portability",async()=>{calls++;return {ok:true,skipped:true};}),{ok:true,skipped:true});
 assert.equal(calls,1);assert.ok([...records.values()].some(r=>r.job==="portability"&&r.status==="skipped"));
 await assert.rejects(trackedExecutiveJob({}, "accounting",async()=>{throw Error("job failed");}),/job failed/);
 assert.equal(await trackedExecutiveJob({},"accounting",async()=>42),42);
});
