// Internal readiness monitoring, deliberately offline. No external actions or secrets.
const DAY=86400000;
const id=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const fail=x=>{throw new TypeError("DSVA_ASSURANCE_"+x);};
function civil(x){if(typeof x!=="string"||!/^20\d\d-\d\d-\d\d$/.test(x))fail("DATE");const t=Date.parse(x+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==x)fail("DATE");return t;}
export const DIRECT_SVA_INTERNAL_EVIDENCE=Object.freeze([
 {key:"tenant_access",priority:"critical",label:"Isolation des clients et contrôles applicatifs"},
 {key:"database_least_privilege",priority:"critical",label:"Rôles SQL dédiés, privilèges minimaux, RLS adaptée"},
 {key:"restore_drill",priority:"critical",label:"Restauration isolée, intégrité, RPO et RTO"},
 {key:"secret_management",priority:"critical",label:"Secrets, rotation, permissions et absence de fuite"},
 {key:"incident_response",priority:"high",label:"Journalisation, alertes et procédure de réponse"},
 {key:"dependency_review",priority:"high",label:"Dépendances, vulnérabilités et contrôles CI"},
 {key:"privacy_review",priority:"high",label:"Minimisation, rétention, droits et sous-traitants"},
 {key:"af2m_service_review",priority:"critical",label:"Revue déontologique documentée par service"},
 {key:"provider_contract_review",priority:"critical",label:"Offres, preuves et validité des conditions"},
 {key:"psp_flow_review",priority:"critical",label:"Qualification indépendante des flux et habilitations"}
].map(Object.freeze));
const locks=Object.freeze({activation_authorized:false,payout_authorized:false,production_configuration_changed:false,external_message_authorized:false,evidence_independently_authenticated:false});
function ratioBp(used,limit){if(limit===0)return null;return Number(BigInt(used)*10000n/BigInt(limit));}
export function reviewDirectSvaInternalAssurance(input={}){
 if(input.business_unit!=="direct_sva")fail("SCOPE");
 const at=civil(input.as_of),policy=input.policy;
 if(!policy||!int(policy.max_evidence_age_days)||policy.max_evidence_age_days<1||policy.max_evidence_age_days>365||!int(policy.warn_usage_bps)||policy.warn_usage_bps<1||policy.warn_usage_bps>10000||!int(policy.critical_usage_bps)||policy.critical_usage_bps<policy.warn_usage_bps||policy.critical_usage_bps>10000)fail("POLICY");
 const evidence=input.evidence??{},metrics=input.metrics??[],partners=input.partners??[];
 if(!evidence||typeof evidence!=="object"||Array.isArray(evidence)||!Array.isArray(metrics)||metrics.length>100||!Array.isArray(partners)||partners.length>500)fail("INPUT");
 const controls=DIRECT_SVA_INTERNAL_EVIDENCE.map(spec=>{
  const e=Object.hasOwn(evidence,spec.key)?evidence[spec.key]:null;
  if(e==null)return {...spec,status:"missing"};
  if(!id(e.reference)||!["pass","fail","partial"].includes(e.result)||!["internal","independent"].includes(e.reviewer))fail("EVIDENCE");
  const checked=civil(e.checked_on),expires=e.valid_until==null?null:civil(e.valid_until);
  if(checked>at||expires!==null&&expires<checked)fail("EVIDENCE_DATE");
  const stale=at-checked>policy.max_evidence_age_days*DAY||expires!==null&&expires<at;
  return {...spec,status:e.result==="fail"?"failed":stale?"stale":e.result==="partial"?"partial":"documented",age_days:(at-checked)/DAY,reviewer:e.reviewer,reference:e.reference};
 });
 const metricIds=new Set(),usage=metrics.map(m=>{
  if(!id(m?.key)||metricIds.has(m.key)||!id(m.reference)||!id(m.unit)||!id(m.scope_reference))fail("METRIC");
  metricIds.add(m.key);const observed=civil(m.observed_on);if(observed>at)fail("METRIC_DATE");
  if(m.used!==null&&!int(m.used)||m.limit!==null&&!int(m.limit))fail("METRIC_VALUE");
  const stale=at-observed>policy.max_evidence_age_days*DAY;
  let status="unknown",ratio=null;
  if(stale)status="stale";
  else if(m.used!==null&&m.limit!==null){
   if(m.limit===0)status=m.used>0?"critical":"zero_limit";
   else{ratio=ratioBp(m.used,m.limit);if(!Number.isSafeInteger(ratio))fail("METRIC_OVERFLOW");status=ratio>=policy.critical_usage_bps?"critical":ratio>=policy.warn_usage_bps?"warning":"below_threshold";}
  }
  return {key:m.key,scope_reference:m.scope_reference,unit:m.unit,used:m.used,limit:m.limit,usage_bps:ratio,status,reference:m.reference};
 });
 const partnerIds=new Set(),followups=partners.map(p=>{
  if(!id(p?.key)||partnerIds.has(p.key)||!id(p.reference)||!["awaiting_reply","reply_received","scheduled","closed","do_not_contact","not_contacted"].includes(p.status))fail("PARTNER");
  partnerIds.add(p.key);const due=p.review_on==null?null:civil(p.review_on),last=p.last_contact_on==null?null:civil(p.last_contact_on);
  if(last!==null&&last>at)fail("PARTNER_DATE");
  const fresh=p.mailbox_checked_on==null?null:civil(p.mailbox_checked_on);
  if(fresh!==null&&fresh>at)fail("PARTNER_DATE");
  const dueReview=p.status==="awaiting_reply"&&last!==null&&due!==null&&due>=last&&due<=at&&fresh===at;
  return {key:p.key,status:p.status,review_due:dueReview,action:dueReview?"draft_review_only":p.status==="awaiting_reply"&&fresh!==at?"refresh_mailbox":"no_followup",reference:p.reference};
 });
 const actions=[
 ...controls.filter(c=>c.status!=="documented").map(c=>({domain:"evidence",key:c.key,priority:c.priority,status:c.status})),
 ...usage.filter(m=>["critical","warning","unknown","stale","zero_limit"].includes(m.status)).map(m=>({domain:"usage",key:m.key,priority:m.status==="critical"?"critical":"high",status:m.status})),
 ...followups.filter(p=>p.action!=="no_followup").map(p=>({domain:"partner",key:p.key,priority:"high",status:p.action}))
 ].sort((a,b)=>Number(b.priority==="critical")-Number(a.priority==="critical")||a.domain.localeCompare(b.domain)||a.key.localeCompare(b.key));
 return {kind:"internal_documentary_assurance",as_of:input.as_of,controls,usage,followups,actions,documented_count:controls.filter(c=>c.status==="documented").length,required_count:controls.length,metrics_complete_claimed:input.metrics_complete_claimed===true,all_internal_checks_documented:controls.every(c=>c.status==="documented"),...locks};
}
