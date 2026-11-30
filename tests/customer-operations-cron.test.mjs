import test from "node:test";
import assert from "node:assert/strict";
import {runCustomerOperationsCron,collectCustomerOperations,customerOperationsLines} from "../backend/src/customer-operations-cron.mjs";
import {portabilityNextStep} from "../assets/client-portability-base.js";
const config={mode:"production",processRole:"api"};
function fixture({lease=true,items={portability:[{id:1}],portability_outbound:[{id:2}]},fail=false}={}){
 const calls=[],owners=new Set();
 const store={
  acquireWorkerLease:async(k,o,ttl)=>{calls.push(["acquire",k,ttl]);owners.add(o);return lease;},
  releaseWorkerLease:async(k,o)=>{assert.ok(owners.has(o));calls.push(["release",k]);},
  scanPortabilityAutomation:async n=>calls.push(["inbound_scan",n]),
  scanOutboundPortabilityAutomation:async n=>calls.push(["outbound_scan",n]),
  claimWork:async(q,o,n,ttl)=>{assert.ok(owners.has(o));assert.equal(n,1);assert.equal(ttl,120);calls.push(["claim",q]);return items[q].splice(0,1);},
  completeWork:async(id,o)=>{assert.ok(owners.has(o));calls.push(["complete",id]);},
  failWork:async(id,o,message)=>{assert.ok(owners.has(o));calls.push(["fail",id,message]);return {state:"retry"};}
 };
 const handlers={portability:async item=>{calls.push(["handle",item.id]);if(fail)throw Error("private provider response");},portability_outbound:async item=>calls.push(["handle",item.id])};
 return {store,handlers,calls};
}
test("API cron shares existing queue claims and isolates failed item",async()=>{
 const f=fixture({fail:true});
 const r=await runCustomerOperationsCron({...f,config,clock:()=>0});
 assert.equal(r.processed,1);assert.equal(r.retried,1);
 assert.ok(f.calls.some(x=>x[0]==="fail"&&x[2]==="PORTABILITY_WORK_REVIEW_REQUIRED"));
 assert.ok(f.calls.some(x=>x[0]==="complete"&&x[1]===2));assert.equal(f.calls.at(-1)[0],"release");
 assert.ok(!JSON.stringify(f.calls).includes("private provider response"));
});
test("worker mode or held lease prevents duplicate execution",async()=>{
 const f=fixture();
 assert.equal((await runCustomerOperationsCron({...f,config:{...config,processRole:"worker"}})).skipped,true);
 assert.equal(f.calls.length,0);
 const b=fixture({lease:false});
 assert.equal((await runCustomerOperationsCron({...b,config})).reason,"already_running");
 assert.equal(b.calls.length,1);
});
test("cron stops starting work at budget and does not claim a batch",async()=>{
 const f=fixture();let t=0;
 const r=await runCustomerOperationsCron({...f,config,clock:()=>{t+=21000;return t;}});
 assert.equal(r.processed,0);assert.ok(!f.calls.some(x=>x[0]==="claim"));
});
test("customer guidance distinguishes requested and recorded dates and hides provider error",()=>{
 assert.match(portabilityNextStep({status:"submitted",automation_last_error:"PORTABILITY_KYC_REQUIRED"}),/identité/);
 assert.match(portabilityNextStep({status:"scheduled",scheduled_at:"2026-12-01"}),/confirmation finale/);
 assert.match(portabilityNextStep({status:"submitted",automation_last_error:"PORTABILITY_SUBMISSION_OUTCOME_UNKNOWN"}),/seconde demande/);
 assert.doesNotMatch(portabilityNextStep({status:"submitted",automation_state:"failed",automation_last_error:"private provider response"}),/private/);
 assert.match(portabilityNextStep({status:"ported"}),/terminée/);
});
test("operational report does not substitute zero when unavailable",async()=>{
 assert.equal(await collectCustomerOperations({}),null);
 assert.match(customerOperationsLines(null).join(" "),/indisponibles/);
 const counts={open_ports:0,blocked_ports:0,missed_scheduled_ports:0,completed_ports_30d:0,due_work:0,dead_letters_30d:0,recorded_api_connections:0,pending_accounts:2,pending_kyc:2,mean_port_hours_30d:null};
 const store={readSql:{begin:async(mode,fn)=>fn({unsafe:async q=>q.startsWith("SET LOCAL")?[]:[counts]})}};
 const r=await collectCustomerOperations(store);assert.equal(r.mean_port_hours_30d,null);assert.match(customerOperationsLines(r).join(" "),/N\/D/);
});
