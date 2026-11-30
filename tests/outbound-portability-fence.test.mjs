import test from "node:test";
import assert from "node:assert/strict";
import {processOutboundPortabilityWork} from "../backend/src/outbound-portability-automation.mjs";
const uuid="11111111-2222-4333-8444-555555555555";
const line=()=>({action_id:12,action_public_id:uuid,action_type:"submit_port_out",action_status:"queued",scoped_exit_line_id:8,exit_line_id:8,action_result:{},
 portability_eligibility_status:"eligible",regulatory_assignor_carrier_id:3,api_connection_id:9,api_connection_state:"active",api_auth_mode:"none",rio_status:"available",
 e164_snapshot:"+33890123456",operator_reference:"PRIOR-RIO-REF",api_settings:{portability_outbound_submit_url:"https://carrier.example.test/submit",portability_outbound_status_url:"https://carrier.example.test/status/{reference}"}});
const setup=(l= line())=>{
 let actionResult=l.action_result,acquired=false;const sql=[],completed=[];
 const store={sql:{unsafe:async(s,params=[])=>{
  sql.push({s,params});
  if(s.startsWith("SELECT a.id AS action_id"))return [{...l,action_result:actionResult}];
  if(s.includes("RETURNING id")){
   if(acquired||Object.hasOwn(actionResult,"operator_submission_fence"))return [];
   acquired=true;actionResult={...actionResult,...JSON.parse(params[1])};return [{id:l.action_id}];
  }
  if(s.startsWith("UPDATE tenant_relation_actions SET result=")){actionResult={...actionResult,...JSON.parse(params[1])};return [];}
  return [];
 }},completeRelationExternalAction:async(...a)=>completed.push(a)};
 return {store,sql,completed,result:()=>actionResult};
};
const item={payload:{action_public_id:uuid}},config={mode:"production"};
const response=body=>({ok:true,status:200,headers:{get:()=>"application/json"},json:async()=>body});
test("prior RIO reference cannot turn a new outbound action into a status GET",async()=>{
 const x=setup();const sent=[];
 await processOutboundPortabilityWork(item,{store:x.store,config,env:{},fetchImpl:async(url,opt)=>{sent.push({url:String(url),method:opt.method});return response({status:"pending",provider_reference:"NEW-PORT-REF"});}});
 assert.deepEqual(sent,[{url:"https://carrier.example.test/submit",method:"POST"}]);
 assert.equal(x.result().operator_action_reference,"NEW-PORT-REF");
 await processOutboundPortabilityWork(item,{store:x.store,config,env:{},fetchImpl:async(url,opt)=>{sent.push({url:String(url),method:opt.method});return response({status:"scheduled",provider_reference:"NEW-PORT-REF",scheduled_at:"2026-12-03T10:00:00Z"});}});
 assert.deepEqual(sent[1],{url:"https://carrier.example.test/status/NEW-PORT-REF",method:"GET"});
 assert.equal(x.completed.length,1);
});
test("ambiguous response cannot be reposted, including after process restart",async()=>{
 const x=setup();let calls=0;
 const opt={store:x.store,config,env:{},fetchImpl:async()=>{calls++;throw Error("lost response");}};
 await processOutboundPortabilityWork(item,opt);
 await processOutboundPortabilityWork(item,opt);
 assert.equal(calls,1);
 assert.equal(x.result().code,"OUTBOUND_PORTABILITY_SUBMISSION_OUTCOME_UNKNOWN");
 assert.equal(x.completed.length,0);
});
test("carrier switch or legacy ambiguous action is held for independent review",async()=>{
 const l=line();l.action_result={operator_submission_fence:{carrier_id:"99",connection_id:"9",line_id:"8"},operator_action_reference:"PORT-REF"};
 const x=setup(l);let calls=0;
 await processOutboundPortabilityWork(item,{store:x.store,config,env:{},fetchImpl:async()=>{calls++;throw Error("unexpected");}});
 assert.equal(calls,0);
 assert.equal(x.result().code,"OUTBOUND_PORTABILITY_SUBMISSION_OUTCOME_UNKNOWN");
});
test("readiness failure records the action id, not an undefined parameter",async()=>{
 const l=line();l.api_connection_id=null;const x=setup(l);
 await processOutboundPortabilityWork(item,{store:x.store,config,env:{},fetchImpl:async()=>{throw Error("unexpected");}});
 assert.equal(x.result().code,"OUTBOUND_PORTABILITY_OPERATOR_API_NOT_READY");
 assert.ok(x.sql.some(x=>x.s.startsWith("UPDATE tenant_relation_actions")&&x.params[0]===12));
});
