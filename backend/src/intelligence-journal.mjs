// Append-only journal using the existing internal audit_log. No new schema.
// Called only by the existing authorized scheduled report, never a public route.
const ACTION="platform.intelligence.review";
const ENTITY="daily_intelligence";
const HEX=/^[a-f0-9]{64}$/;
export async function persistIntelligenceReview(store,review){
 const sql=store?.sql;
 if(typeof sql?.begin!=="function")return {status:"unavailable",persisted:false};
 if(review?.schema_version!=="pgi-intelligence-daily/1"||typeof review.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(review.date)||!HEX.test(review.review_reference||"")||!Array.isArray(review.journal)||!Array.isArray(review.tasks)||review.tasks.length>50)return {status:"invalid_review",persisted:false};
 // Only machine-generated status and action codes, optional daily aggregate
 // economics and public content hashes. No call/customer IDs or credentials.
 const details={schema_version:"pgi-intelligence-journal/1",review_reference:review.review_reference,status:review.status,
  coverage:review.journal.map(x=>({source:x.source,status:x.status})),
  tasks:review.tasks.map(x=>({reference:x.reference,source:x.source,code:x.code,priority:x.priority})),external_evidence_verified:false};
 if(review.autonomy_observations){
  const o=review.autonomy_observations,e=o.economics,fingerprints={};
  for(const key of ["arcep","af2m","dgccrf","cnil","acpr","dialotel","axialys"])if(typeof o.fingerprints?.[key]==="string"&&HEX.test(o.fingerprints[key]))fingerprints[key]=o.fingerprints[key];
  const economics=e?.basis==="recorded_call_contribution_v1"&&typeof e.cutoff==="string"&&/^20\d{2}-\d{2}-\d{2}T\d{2}:00:00Z$/.test(e.cutoff)&&Number.isSafeInteger(e.scoped_calls)&&e.scoped_calls>0&&typeof e.net_contribution_ht==="string"&&/^-?\d{1,20}\.\d{6}$/.test(e.net_contribution_ht)?{basis:e.basis,cutoff:e.cutoff,scoped_calls:e.scoped_calls,net_contribution_ht:e.net_contribution_ht}:null;
  details.autonomy_observations={fingerprints,economics};
 }
 try{
  return await sql.begin(async tx=>{
   // Nonblocking transaction lock; same date serializes all writers using this
   // path. Repeated identical results do not append another audit record.
   const [lock]=await tx.unsafe("SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS acquired",["pgi:intelligence:"+review.date]);
   if(lock?.acquired!==true)return {status:"busy",persisted:false};
   const previous=await tx.unsafe("SELECT id FROM audit_log WHERE entity_type=$1 AND entity_id=$2 AND action=$3 AND details->>'review_reference'=$4 LIMIT 1",[ENTITY,review.date,ACTION,review.review_reference]);
   if(previous.length)return {status:"already_recorded",persisted:true};
   const rows=await tx.unsafe("INSERT INTO audit_log(action,entity_type,entity_id,details) VALUES($1,$2,$3,$4::jsonb) RETURNING id",[ACTION,ENTITY,review.date,JSON.stringify(details)]);
   if(rows.length!==1)throw Error("INTELLIGENCE_JOURNAL_WRITE_UNCONFIRMED");
   return {status:"recorded",persisted:true};
  });
 }catch{return {status:"unavailable",persisted:false};}
}
