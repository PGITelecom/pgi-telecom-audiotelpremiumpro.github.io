import {readWebsiteVisibility} from "./website-visibility.mjs";
import {collectCustomerOperations} from "./customer-operations-cron.mjs";
import {COMPETITIVE_AXES} from "./competitive-intelligence.mjs";
import {compareRecordedEconomics,compareActionRecurrence} from "./autonomous-source-observations.mjs";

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
const AXIS_STATES=new Set(["automatic_recorded_review","automatic_partial_review","waiting_evidence","waiting_external_evidence"]);
export function axisCoverage(journal){
 const states=new Map();
 for(const r of journal?.coverage||[])if(AXIS_STATES.has(r.status)&&r.source.startsWith("auto_"))states.set(r.source.slice(5),r.status);
 return COMPETITIVE_AXES.map(axis=>({axis,status:states.get(axis)||"not_observed",signals:states.has(axis)?(journal?.tasks||[]).filter(t=>t.source==="auto_"+axis).length:null}));
}
function validEconomic(e){
 return e?.basis==="recorded_call_contribution_v1"&&typeof e.cutoff==="string"&&Number.isFinite(Date.parse(e.cutoff))&&Number.isSafeInteger(e.scoped_calls)&&e.scoped_calls>0&&typeof e.net_contribution_ht==="string"&&/^-?\d{1,20}\.\d{6}$/.test(e.net_contribution_ht)?e:null;
}
export function summarizeExecutiveHistory(rows=[]){
 const seen=new Set(),usable=[];
 for(const raw of rows.slice(0,14)){
  const journal=publicExecutiveJournal(raw);
  if(!journal||seen.has(journal.date))continue;
  seen.add(journal.date);usable.push({journal,economic:validEconomic(raw.details.autonomy_observations?.economics)});
 }
 usable.sort((a,b)=>b.journal.date.localeCompare(a.journal.date));
 const latest=usable[0],previous=usable[1];
 const consecutive=latest&&previous&&Date.parse(latest.journal.date)-Date.parse(previous.journal.date)===86400000;
 const economics=consecutive?compareRecordedEconomics(latest.economic,previous.economic):null;
 const recurrence=consecutive?compareActionRecurrence({tasks:latest.journal.tasks,journal:latest.journal.coverage},previous.journal):null;
 return {journal:latest?.journal||null,axes:axisCoverage(latest?.journal),history:usable.map(({journal:j})=>({date:j.date,recorded_at:j.recorded_at,signals:j.tasks.length,critical:j.tasks.filter(t=>t.priority==="critical").length,observed:axisCoverage(j).filter(a=>a.status.startsWith("automatic_")).length})),outcomes:{economics,recurrence}};
}
async function readJournal(store){
 if(typeof store?.readSql?.begin!=="function")return summarizeExecutiveHistory();
 try{return await store.readSql.begin("read only",async tx=>{
  await tx.unsafe("SET LOCAL statement_timeout = '1500ms'");
  const rows=await tx.unsafe("SELECT DISTINCT ON (entity_id) entity_id,occurred_at,details FROM audit_log WHERE entity_type='daily_intelligence' AND action='platform.intelligence.review' AND occurred_at>=now()-interval '14 days' ORDER BY entity_id DESC,occurred_at DESC,id DESC LIMIT 14");
  return summarizeExecutiveHistory(rows);
 });}catch{return summarizeExecutiveHistory();}
}
const JOBS=["accounting","portability","daily_report"];
// Best-effort execution evidence only, never rerun a job because journaling failed.
export async function recordExecutiveJob(store,job,status,now=new Date()){
 if(!JOBS.includes(job)||!["success","failed","skipped"].includes(status)||typeof store?.sql?.begin!=="function")return false;
 try{return await store.sql.begin(async tx=>{
  await tx.unsafe("SET LOCAL statement_timeout = '1500ms'");
  const id=job+":"+now.toISOString().slice(0,13)+":"+status;
  const [lock]=await tx.unsafe("SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS acquired",["pgi:executive-job:"+id]);
  if(lock?.acquired!==true)return false;
  const old=await tx.unsafe("SELECT id FROM audit_log WHERE entity_type='executive_job' AND entity_id=$1 AND action='platform.executive.job' LIMIT 1",[id]);
  if(old.length)return true;
  const rows=await tx.unsafe("INSERT INTO audit_log(action,entity_type,entity_id,details) VALUES('platform.executive.job','executive_job',$1,$2::jsonb) RETURNING id",[id,JSON.stringify({job,status})]);
  return rows.length===1;
 });}catch{return false;}
}
export async function trackedExecutiveJob(store,job,run){
 let result;
 try{result=await run();}catch(e){await recordExecutiveJob(store,job,"failed");throw e;}
 await recordExecutiveJob(store,job,result?.ok===false?"failed":result?.skipped===true?"skipped":"success");
 return result;
}
async function readJobs(store){
 if(typeof store?.readSql?.begin!=="function")return {};
 try{return await store.readSql.begin("read only",async tx=>{
  await tx.unsafe("SET LOCAL statement_timeout = '1500ms'");
  const rows=await tx.unsafe("SELECT DISTINCT ON (details->>'job',details->>'status') details->>'job' AS job,details->>'status' AS status,occurred_at FROM audit_log WHERE entity_type='executive_job' AND action='platform.executive.job' AND occurred_at>=now()-interval '7 days' AND details->>'job' IN ('accounting','portability','daily_report') AND details->>'status' IN ('success','failed','skipped') ORDER BY details->>'job',details->>'status',occurred_at DESC,id DESC");
  const out={};for(const r of rows){const t=new Date(r.occurred_at);if(JOBS.includes(r.job)&&["success","failed","skipped"].includes(r.status)&&Number.isFinite(t.getTime()))(out[r.job]||={})[r.status]=t.toISOString();}return out;
 });}catch{return {};}
}
export async function executiveWorkspace(store,now=new Date()){
 const [review,operations,jobs,visibility]=await Promise.all([readJournal(store),collectCustomerOperations(store),readJobs(store),readWebsiteVisibility(store,now)]);
 const {journal,axes,history,outcomes}=review;
 return {schema_version:"pgi-executive-workspace/1",generated_at:now.toISOString(),journal,axes,history,outcomes,operations,visibility,
  schedules:{accounting:"Toutes les heures, minute 00 UTC",portability:"Toutes les heures, minute 15 UTC",daily_report:"20 h Europe/Paris, reprise prévue à 21 h"},
  execution_evidence:{daily_report_journal_at:journal?.recorded_at||null,accounting_last_success_at:jobs.accounting?.success||null,portability_last_success_at:jobs.portability?.success||null,jobs},
  // The audit record proves a recorded review, not delivery of the report.
  bank_balance:null,recurring_revenue:null,external_execution_authorized:false};
}
