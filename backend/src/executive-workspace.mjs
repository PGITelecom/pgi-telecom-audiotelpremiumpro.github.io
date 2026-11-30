import {collectCustomerOperations} from "./customer-operations-cron.mjs";

const code=v=>typeof v==="string"&&/^[a-zA-Z0-9_:.\-]{1,100}$/.test(v)?v:null;
export function publicExecutiveJournal(row){
 const d=row?.details;
 if(d?.schema_version!=="pgi-intelligence-journal/1"||!Array.isArray(d.tasks)||!Array.isArray(d.coverage))return null;
 const stamp=new Date(row.occurred_at);
 if(!Number.isFinite(stamp.getTime())||!/^20\d{2}-\d{2}-\d{2}$/.test(String(row.entity_id)))return null;
 const rank={critical:0,high:1,warning:2,medium:3,normal:4,low:5,info:6};
 const tasks=d.tasks.slice(0,50).filter(t=>t&&code(t.source)&&code(t.code)&&Object.hasOwn(rank,t.priority))
  .map(t=>({source:t.source,code:t.code,priority:t.priority})).sort((a,b)=>rank[a.priority]-rank[b.priority]||a.source.localeCompare(b.source)||a.code.localeCompare(b.code));
 const coverage=d.coverage.slice(0,50).filter(t=>t&&code(t.source)&&code(t.status)).map(t=>({source:t.source,status:t.status}));
 return {date:row.entity_id,recorded_at:stamp.toISOString(),status:code(d.status),tasks,coverage,external_evidence_verified:false};
}
async function readJournal(store){
 if(typeof store?.readSql?.begin!=="function")return null;
 try{return await store.readSql.begin("read only",async tx=>{
  await tx.unsafe("SET LOCAL statement_timeout = '1500ms'");
  const [r]=await tx.unsafe("SELECT entity_id,occurred_at,details FROM audit_log WHERE entity_type='daily_intelligence' AND action='platform.intelligence.review' ORDER BY occurred_at DESC,id DESC LIMIT 1");
  return publicExecutiveJournal(r);
 });}catch{return null;}
}
export async function executiveWorkspace(store,now=new Date()){
 const [journal,operations]=await Promise.all([readJournal(store),collectCustomerOperations(store)]);
 return {schema_version:"pgi-executive-workspace/1",generated_at:now.toISOString(),journal,operations,
  schedules:{accounting:"Toutes les heures, minute 00 UTC",portability:"Toutes les heures, minute 15 UTC",daily_report:"20 h Europe/Paris, reprise prévue à 21 h"},
  execution_evidence:{daily_report_journal_at:journal?.recorded_at||null,accounting_last_success_at:null,portability_last_success_at:null},
  // The audit record proves a recorded review, not delivery of the report.
  bank_balance:null,recurring_revenue:null,external_execution_authorized:false};
}
