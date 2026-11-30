// Bounded external observation and outcome comparison. No external mutation.
import {createHash} from "node:crypto";
import {collectHubSpotCommercialObservation} from "./hubspot-crm.mjs";
import {voiceRiskSnapshot} from "./voice-risk-review.mjs";
const HASH=/^[a-f0-9]{64}$/;
export const PUBLIC_SOURCES=Object.freeze({
 arcep:"https://www.arcep.fr/mes-demarches-et-services/acteurs-regules/operateurs-telecoms/fiches-pratiques/operateurs-telecoms-affectation-des-numeros-de-telephone.html",
 af2m:"https://af2m.org/rd-sva/",
 dgccrf:"https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/numeros-surtaxes-et-pieges-sur-internet-attention-aux-mauvaises-surprises",
 cnil:"https://www.cnil.fr/fr/la-prospection-commerciale",
 acpr:"https://acpr.banque-france.fr/en/node/26817",
 dialotel:"https://www.dialotel.fr/tarifs/",
 axialys:"https://guide.axialys.com/guide/gestion-des-alertes/"
});
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
async function inspectPage(url,fetchImpl){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2500);
 let reader;
 try{
  const r=await fetchImpl(url,{method:"GET",redirect:"error",signal:controller.signal,headers:{Accept:"text/html", "User-Agent":"PGI-Telecom-public-document-watch/1.0"}});
  if(!r.ok||!/^text\/html\b/i.test(r.headers.get("content-type")||"")||!r.body)return null;
  reader=r.body.getReader();const digest=createHash("sha256");let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){controller.abort();return null;}digest.update(value);}
  return size>0?digest.digest("hex"):null;
 }catch{return null;}finally{clearTimeout(timer);if(reader)try{await reader.cancel();}catch{}}
}
export async function collectPublicWatch(fetchImpl=fetch){
 const entries=await Promise.all(Object.entries(PUBLIC_SOURCES).map(async([key,url])=>[key,await inspectPage(url,fetchImpl)]));
 return Object.fromEntries(entries);
}
export function normalizeFingerprints(raw){
 const out={};for(const key of Object.keys(PUBLIC_SOURCES))if(typeof raw?.[key]==="string"&&HASH.test(raw[key]))out[key]=raw[key];return out;
}
export function comparePublicWatch(current,prior,keys){
 const now=normalizeFingerprints(current),before=normalizeFingerprints(prior);
 return {available:keys.filter(k=>now[k]).length,total:keys.length,changed:keys.filter(k=>now[k]&&before[k]&&now[k]!==before[k]),baseline_missing:keys.filter(k=>now[k]&&!before[k])};
}
export async function readPreviousAutonomy(store,date){
 try{
  if(typeof store?.sql?.unsafe!=="function"||!/^20\d{2}-\d{2}-\d{2}$/.test(date))return null;
  const query=tx=>tx.unsafe("SELECT details FROM audit_log WHERE entity_type='daily_intelligence' AND entity_id=($1::date-1)::text AND action='platform.intelligence.review' ORDER BY occurred_at DESC,id DESC LIMIT 1",[date]);
  const [r]=typeof store.sql.begin==="function"?await store.sql.begin("read only",async tx=>{await tx.unsafe("SET LOCAL statement_timeout = '1500ms'");return query(tx);}):await query(store.sql);
  return r?.details||null;
 }catch{return null;}
}
// The existing restore script records drills in this table. Do not equate
// the recorded duration and file-age estimate with independent RTO/RPO proof.
export async function collectRecoveryObservation(store,now){
 try{
  if(typeof store?.sql?.begin!=="function"||!(now instanceof Date)||!Number.isFinite(now.getTime()))return null;
  return await store.sql.begin("read only",async tx=>{
   await tx.unsafe("SET LOCAL statement_timeout = '1500ms'");
   const [r]=await tx.unsafe("SELECT status, observed_rpo_seconds, observed_rto_seconds, floor(extract(epoch FROM ($1::timestamptz-completed_at)))::bigint::text AS age_seconds FROM disaster_recovery_drills WHERE drill_type='restore' AND started_at<=$1::timestamptz ORDER BY started_at DESC,id DESC LIMIT 1",[now.toISOString()]);
   if(!r||!["running","passed","failed"].includes(r.status))return null;
   const age=typeof r.age_seconds==="string"&&/^\d{1,12}$/.test(r.age_seconds)?Number(r.age_seconds):null;
   const rpo=count(r.observed_rpo_seconds),rto=count(r.observed_rto_seconds);
   const usable=r.status==="passed"&&age!==null&&rpo!==null&&rto!==null;
   return {status:r.status,age_seconds:age,rpo_file_age_seconds:rpo,rto_seconds:rto,review_required:!usable||age>30*86400,independent_recovery_verified:false};
  });
 }catch{return null;}
}
export async function collectAutonomySources({store,date,now,config={},fetchImpl=fetch}){
 // Only in the existing authorized scheduled job. The public watch can be
 // disabled by the deployment operator. No URL can be supplied by a caller.
 const [prior,crm,pages,voice,recovery]=await Promise.all([
  readPreviousAutonomy(store,date),
  config.autonomyExternalReadsEnabled===true?collectHubSpotCommercialObservation({fetchImpl}):null,
  config.autonomyExternalReadsEnabled===true?collectPublicWatch(fetchImpl):{},
  (async()=>{try{if(typeof store?.sql?.begin!=="function")return null;return await store.sql.begin("read only",async tx=>{await tx.unsafe("SET LOCAL statement_timeout = '2500ms'");return voiceRiskSnapshot({sql:tx},now);});}catch{return null;}})(),
  collectRecoveryObservation(store,now)
 ]);
 return {prior,crm,pages,voice,recovery};
}
export function sourceObservations(sources={},exceptions){
 const counts=exceptions?.data?.expiry_and_review_counts;
 const ex=exceptions?.available===true&&Array.isArray(exceptions.data?.overdue_candidates)&&count(counts?.incomplete_settlements)!==null;
 const crm=sources.crm?.status==="recorded_crm_scope"&&count(sources.crm.deal_count)!==null;
 const voice=sources.voice?.schema_version==="pgi-recorded-voice-risk/1"&&sources.voice.status==="review"&&sources.voice.groups_truncated===false&&Array.isArray(sources.voice.groups)&&sources.voice.groups.length>0;
 const prior=sources.prior?.autonomy_observations?.fingerprints;
 const regulatory=comparePublicWatch(sources.pages,prior,["arcep","af2m","dgccrf","cnil","acpr"]);
 const competition=comparePublicWatch(sources.pages,prior,["dialotel","axialys"]);
 const summarize=x=>x.available+"/"+x.total+" pages lues ; "+x.changed.length+" empreinte(s) différente(s), "+x.baseline_missing.length+" sans référence antérieure. Revue humaine du contenu nécessaire.";
 return {
  cash:ex?{reason:"Échéances opérateurs enregistrées contrôlées ; solde bancaire propre et décaissements complets absents.",signal:exceptions.data.overdue_candidates.length>0}:null,
  sales:crm?{reason:"HubSpot : "+sources.crm.deal_count+" dossiers dans le périmètre commercial configuré ; coûts d'acquisition et conversions non qualifiés.",signal:false}:null,
  offer:ex&&count(counts.carrier_contracts_expiring)!==null?{reason:"Échéances des contrats enregistrés surveillées ; tarifs complets et coûts à authentifier.",signal:counts.carrier_contracts_expiring>0}:null,
  network:voice?{reason:"CDR et qualité vocale enregistrés examinés ; capacité de pointe et prévision non vérifiées.",signal:sources.voice.groups.some(g=>Array.isArray(g.alerts)&&g.alerts.length>0)}:null,
  recovery:sources.recovery?{reason:"Dernier exercice de restauration enregistré : "+sources.recovery.status+" ; durée "+(sources.recovery.rto_seconds??"N/D")+" s, âge estimé du fichier "+(sources.recovery.rpo_file_age_seconds??"N/D")+" s. Pas de preuve indépendante ni garantie de sauvegarde actuelle.",signal:sources.recovery.review_required!==false}:null,
  regulatory:regulatory.available?{reason:summarize(regulatory),signal:regulatory.changed.length>0||regulatory.baseline_missing.length>0||regulatory.available<regulatory.total}:null,
  competition:competition.available?{reason:summarize(competition),signal:competition.changed.length>0||competition.baseline_missing.length>0||competition.available<competition.total}:null
 };
}
// Record a comparable daily aggregate only if every stored scoped call can
// be evaluated. This does not certify external completeness or net profit.
export function economicObservation(revenue){
 const n=count(revenue?.scoped_calls),amount=revenue?.net_contribution_ht;
 if(revenue?.schema_version!=="pgi-daily-revenue-assurance/1"||!["documentary_scope_only","review_required"].includes(revenue.status)||!Array.isArray(revenue.alerts)||revenue.alerts.some(a=>a!=="loss_making_calls_review")||revenue.business_unit!=="audiotel_platform"||revenue.currency!=="EUR"||!n||revenue.evaluable_calls!==n||typeof amount!=="string"||! /^-?\d{1,20}\.\d{6}$/.test(amount)||typeof revenue.to_utc!=="string"||!/^20\d{2}-\d{2}-\d{2}T\d{2}:00:00Z$/.test(revenue.to_utc)||Date.parse(revenue.to_utc)-Date.parse(revenue.from_utc)!==86400000)return null;
 return {basis:"recorded_call_contribution_v1",cutoff:revenue.to_utc,scoped_calls:n,net_contribution_ht:amount};
}
const micro=x=>BigInt(x.replace(".",""));
function decimal(n){const a=n<0n?-n:n;return (n<0n?"-":"")+a/1000000n+"."+String(a%1000000n).padStart(6,"0");}
export function compareRecordedEconomics(current,previous){
 if(!current||!previous||current.basis!==previous.basis||!Number.isSafeInteger(previous.scoped_calls)||previous.scoped_calls<1||typeof previous.net_contribution_ht!=="string"||! /^-?\d{1,20}\.\d{6}$/.test(previous.net_contribution_ht)||Date.parse(current.cutoff)-Date.parse(previous.cutoff)!==86400000)return null;
 return {delta_recorded_contribution_ht:decimal(micro(current.net_contribution_ht)-micro(previous.net_contribution_ht)),previous_calls:previous.scoped_calls,current_calls:current.scoped_calls,causal_gain_verified:false};
}
export function compareActionRecurrence(review,previous){
 if(!Array.isArray(review?.tasks)||!Array.isArray(previous?.tasks)||!Array.isArray(previous?.coverage)||!Array.isArray(review?.journal))return null;
 const current=new Set(review.tasks.map(t=>t.source+":"+t.code)),comparable=new Set(review.journal.filter(j=>j.status==="automatic_recorded_review"&&previous.coverage.some(p=>p.source===j.source&&p.status===j.status)).map(j=>j.source));
 const old=new Set(previous.tasks.filter(t=>comparable.has(t.source)).map(t=>t.source+":"+t.code));
 return {persistent:[...old].filter(k=>current.has(k)).length,not_reobserved:[...old].filter(k=>!current.has(k)).length,comparable_sources:comparable.size,resolution_verified:false};
}
export function attachAutonomyObservations(review,sources,revenue){
 if(!review)return review;
 const observations={fingerprints:normalizeFingerprints(sources?.pages),economics:economicObservation(revenue)};
 const metrics={economics:compareRecordedEconomics(observations.economics,sources?.prior?.autonomy_observations?.economics),recurrence:compareActionRecurrence(review,sources?.prior)};
 return {...review,autonomy_observations:observations,autonomy_metrics:metrics,review_reference:createHash("sha256").update(JSON.stringify([review.review_reference,observations,metrics])).digest("hex")};
}
export function autonomyOutcomeLines(review){
 const m=review?.autonomy_metrics;if(!m)return ["Mesure des résultats : historique comparable indisponible.",""];
 const lines=["Mesure des résultats enregistrés"];
 if(m.economics)lines.push("Variation de contribution enregistrée : "+m.economics.delta_recorded_contribution_ht+" EUR HT ; volumes "+m.economics.previous_calls+" / "+m.economics.current_calls+". Aucun gain causal démontré.");
 else lines.push("Variation de contribution : N/D (périmètre comparable incomplet).");
 if(m.recurrence)lines.push("Signaux persistants : "+m.recurrence.persistent+" ; non réobservés : "+m.recurrence.not_reobserved+" ; sources comparables : "+m.recurrence.comparable_sources+". Une absence de signal ne prouve pas une résolution.");
 return [...lines,""];
}
