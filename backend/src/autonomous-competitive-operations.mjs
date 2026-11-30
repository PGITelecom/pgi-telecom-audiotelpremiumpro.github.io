// Automatic, bounded observation using the existing daily report. No new
// scheduler, external action, configuration change or financial write.
import {createHash} from "node:crypto";
import {COMPETITIVE_AXES,competitiveDailySignals} from "./competitive-intelligence.mjs";
const DAY=86400000;
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const validDate=x=>typeof x==="string"&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const fmt=t=>new Date(t).toISOString();
const unavailable=reason=>({status:"unavailable",reason});
// Fixed 15 complete UTC 24h intervals ending at the same report cutoff.
// Only externally scoped EUR connected call records, bounded before grouping.
// No tenant identifiers returned or persisted. Empty or truncated history is
// not evidence of no fraud, good retention or a working network.
export const AUTONOMOUS_TRAFFIC_SQL=`
WITH scoped AS MATERIALIZED (
 SELECT c.started_at,c.tenant_id
 FROM calls c JOIN tenants t ON t.id=c.tenant_id
 WHERE t.tenant_type<>'internal' AND c.currency='EUR'
 AND c.call_status='connected' AND c.started_at >= $1::timestamptz
 AND c.started_at < $2::timestamptz
 ORDER BY c.started_at,c.id LIMIT 10001
), days AS (
 SELECT floor(extract(epoch FROM (started_at-$1::timestamptz))/86400)::int AS bucket,count(*)::int AS n
 FROM scoped GROUP BY 1
), tenants_by_period AS (
 SELECT tenant_id,count(*) FILTER(WHERE started_at<$2::timestamptz-interval '192 hours')::int AS prior,
 count(*) FILTER(WHERE started_at>=$2::timestamptz-interval '192 hours' AND started_at<$2::timestamptz-interval '24 hours')::int AS recent
 FROM scoped GROUP BY tenant_id
)
SELECT (SELECT count(*)::int FROM scoped) AS total,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('bucket',bucket,'n',n) ORDER BY bucket) FROM days),'[]'::jsonb) AS buckets,
 (SELECT count(*) FILTER(WHERE prior>=20)::int FROM tenants_by_period) AS comparable_tenants,
 (SELECT count(*) FILTER(WHERE prior>=20 AND recent*2<=prior)::int FROM tenants_by_period) AS decline_candidates
`;
export async function collectAutonomousTraffic(store,revenue){
 try{
  if(revenue?.schema_version!=="pgi-daily-revenue-assurance/1"||revenue.status==="unavailable"||typeof store?.readSql?.unsafe!=="function")return unavailable("source_unavailable");
  const end=Date.parse(revenue.to_utc),start=end-15*DAY;
  if(!Number.isFinite(end)||end%3600000!==0||revenue.business_unit!=="audiotel_platform"||revenue.currency!=="EUR"||Date.parse(revenue.from_utc)!==end-DAY)return unavailable("window_unavailable");
  const [r]=await store.readSql.unsafe(AUTONOMOUS_TRAFFIC_SQL,[fmt(start),fmt(end)]);
  const total=count(r?.total),eligible=count(r?.comparable_tenants),decline=count(r?.decline_candidates);
  if(total===null||total>10000||eligible===null||decline===null||decline>eligible||eligible*20>total||!Array.isArray(r.buckets)||r.buckets.length>15)return unavailable("bounded_or_invalid_history");
  const buckets=Array(15).fill(0),seen=new Set();
  for(const x of r.buckets){const i=count(x?.bucket),n=count(x?.n);if(i===null||i>=15||n===null||n===0||seen.has(i))return unavailable("invalid_buckets");seen.add(i);buckets[i]=n;}
  if(buckets.reduce((a,b)=>a+b,0)!==total||count(revenue.scoped_calls)!==buckets[14])return unavailable("snapshot_mismatch");
  const baseline=buckets.slice(0,14),baselineTotal=baseline.reduce((a,b)=>a+b,0);
  // Compare only substantial, nonempty recorded history; no inference of
  // completeness or fraud. Use exact integer comparisons.
  const baselineUsable=baseline.every(n=>n>0)&&baselineTotal>=140;
  const unusual=baselineUsable&&buckets[14]*14>=3*baselineTotal;
  return {status:total?"recorded_history_only":"no_recorded_history",total,comparable_tenants:eligible,decline_candidates:decline,baseline_usable:baselineUsable,unusual_volume_review:unusual,external_completeness_verified:false,fraud_confirmed:false,churn_probability:null};
 }catch{return unavailable("query_or_consistency_failure");}
}
const external=Object.freeze({
 cash:"authenticated_own_cash_and_due_dates",sales:"qualified_crm_and_acquisition_costs",offer:"authenticated_contract_rates_and_full_costs",
 network:"measured_peak_capacity_and_comparable_telemetry",recovery:"authenticated_backup_and_restore_drill",
 regulatory:"official_source_collection",competition:"comparable_public_offer_collection"
});
export function coordinateAutonomousAxes({date,snapshot={},revenue,exceptions,wholesale,traffic}={}){
 if(!validDate(date))throw Error("AUTONOMOUS_DATE");
 const rows=[],tasks=[];
 const put=(axis,status,reason,code=null,priority="high")=>{
  rows.push({axis,status,reason});
  if(code)tasks.push({reference:hash([date,"auto_"+axis,code]),source:"auto_"+axis,code,priority,detail:reason});
 };
 const rv=revenue?.schema_version==="pgi-daily-revenue-assurance/1"&&Array.isArray(revenue.alerts)&&revenue.status!=="unavailable"&&count(revenue.scoped_calls)!==null&&count(revenue.evaluable_calls)!==null&&revenue.evaluable_calls<=revenue.scoped_calls;
 if(!rv||!revenue.evaluable_calls)put("profit","waiting_evidence","Rentabilité : données d'appels évaluables manquantes.","profit_evidence_missing");
 else put("profit","automatic_recorded_review","Rentabilité : contribution enregistrée contrôlée, hors coûts non enregistrés.",revenue.alerts.length?"profit_signal_review":null);
 const ex=exceptions?.available===true&&Array.isArray(exceptions.data?.overdue_candidates);
 const counts=exceptions?.data?.expiry_and_review_counts;
 const disputes=count(counts?.disputed_settlements),incomplete=count(counts?.incomplete_settlements);
 if(!ex||disputes===null||incomplete===null)put("disputes","waiting_evidence","Litiges : relevés et échéances incomplets.","dispute_evidence_missing");
 else put("disputes","automatic_recorded_review","Litiges : candidats de règlement et relevés contrôlés ; pièces externes requises.",disputes||incomplete||exceptions.data.overdue_candidates.length?"dispute_candidate_review":null);
 const tr=traffic?.status==="recorded_history_only"&&count(traffic.comparable_tenants)!==null&&count(traffic.decline_candidates)!==null&&traffic.decline_candidates<=traffic.comparable_tenants;
 if(!tr||!traffic.comparable_tenants)put("retention","waiting_evidence","Fidélisation : historique enregistré insuffisant.","retention_history_missing");
 else put("retention","automatic_recorded_review","Fidélisation : comparaison de deux semaines de trafic enregistré.",traffic.decline_candidates?"traffic_decline_review":null);
 if(!tr||traffic.baseline_usable!==true)put("fraud","waiting_evidence","Fraude : historique de trafic comparable insuffisant.","fraud_history_missing");
 else put("fraud","automatic_recorded_review","Risque : volumes enregistrés comparés, sans qualifier une fraude.",traffic.unusual_volume_review===true?"unusual_volume_review":null,"critical");
 const routes=wholesale?.data?.logical_routes;
 if(wholesale?.available!==true||!Array.isArray(routes)||!routes.length){
  put("healing","waiting_evidence","Rétablissement : aucune route enregistrée exploitable.","route_evidence_missing");
  put("connector","waiting_evidence","Connecteurs : profils et connexions réels à qualifier.","connector_evidence_missing");
 }else{
  const risky=routes.some(r=>r?.active_carrier&&r.active_connection_state==="active"&&(!r.standby_carrier||!["ready","active","standby"].includes(r.standby_connection_state)));
  put("healing","automatic_partial_review","Rétablissement : contrôle des routes enregistrées, sans bascule.",risky?"standby_review":null,"critical");
  put("connector","automatic_partial_review","Connecteurs : inventaire des routes disponible ; recette et profils complets requis.","connector_acceptance_required");
 }
 const support=competitiveDailySignals(snapshot);
 if([support.critical_open,support.first_response_overdue,support.resolution_overdue].some(x=>x===null))put("support","waiting_evidence","Support plateforme : compteurs incomplets.","support_evidence_missing");
 else put("support","automatic_recorded_review","Support plateforme : priorisation automatique des tickets en retard.",support.actions.some(a=>a.startsWith("prioritize_"))?"support_priority_review":null,support.critical_open>0?"critical":"high");
 if(support.recorded_connected_ratio_bps===null)put("customer","waiting_evidence","Performance client : ratio plateforme non évaluable.","customer_evidence_missing");
 else put("customer","automatic_partial_review","Performance : ratio global plateforme disponible, données par client et résultats disjoints requis.");
 for(const [axis,reason] of Object.entries(external))put(axis,"waiting_external_evidence",reason,"qualified_source_required");
 rows.sort((a,b)=>COMPETITIVE_AXES.indexOf(a.axis)-COMPETITIVE_AXES.indexOf(b.axis));
 const journal=rows.map(r=>({source:"auto_"+r.axis,status:r.status}));
 return {schema_version:"pgi-autonomous-axes/1",date,rows,journal,tasks,coverage:{total:COMPETITIVE_AXES.length,automatic_recorded_or_partial:rows.filter(r=>r.status.startsWith("automatic_")).length},external_evidence_verified:false,external_execution_authorized:false};
}
// Extend the already deduplicated journal, not a second transaction or cron.
export function mergeAutonomousJournal(review,axes){
 if(!review||!axes||review.date!==axes.date||review.schema_version!=="pgi-intelligence-daily/1")return review;
 const journal=[...review.journal,...axes.journal],tasks=[...review.tasks,...axes.tasks];
 if(tasks.length>50)throw Error("AUTONOMOUS_JOURNAL_LIMIT");
 const order={critical:0,high:1};
 tasks.sort((a,b)=>(order[a.priority]??2)-(order[b.priority]??2)||a.source.localeCompare(b.source,"en")||a.code.localeCompare(b.code,"en"));
 return {...review,journal,tasks,review_reference:hash([review.date,journal,tasks]),status:journal.some(x=>x.status==="unavailable"||x.status.startsWith("waiting_"))?"partial":tasks.length?"review_required":review.status};
}
export function autonomousAxesLines(r){
 if(!r)return ["Autonomie des 15 axes : données indisponibles.",""];
 return ["Autonomie des 15 axes | "+r.coverage.automatic_recorded_or_partial+"/15 axes avec observation automatique interne (partielle ou enregistrée).",...r.rows.map(x=>x.axis+" : "+x.status+" | "+x.reason),"Les sources externes non raccordées restent en attente. Aucun paiement, tarif, contact ou routage exécuté.",""];
}
