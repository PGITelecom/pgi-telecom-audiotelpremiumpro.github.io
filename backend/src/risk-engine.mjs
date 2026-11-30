function n(v){const x=Number(v);return Number.isFinite(x)?x:0;}
function q(a,b){return b>0?a/b:0;}
const REQUIRED=["calls_7d","failed_7d","expected_7d","variance_7d","calls_last_hour","avg_hourly_7d","service_critical","regulatory_blocking","queue_dead_lettered"];
function knownNumber(v){return (typeof v==="number"||(typeof v==="string"&&v.trim()!==""&&/^-?\d+(?:\.\d+)?$/.test(v.trim())))&&Number.isFinite(Number(v));}
export function assessOperationalRisk(features={}){
  const invalid=REQUIRED.filter(k=>!Object.hasOwn(features,k)||!knownNumber(features[k])||(k!=="variance_7d"&&Number(features[k])<0));
  const calls=Math.max(0,n(features.calls_7d)),failed=Math.max(0,n(features.failed_7d));
  const expected=Math.max(0,n(features.expected_7d)),variance=Math.abs(n(features.variance_7d));
  const lastHour=Math.max(0,n(features.calls_last_hour)),avgHourly=Math.max(0,n(features.avg_hourly_7d));
  const failureRatio=q(failed,calls),varianceRatio=q(variance,expected);
  const surgeRatio=avgHourly>0?lastHour/avgHourly:(lastHour>0?10:0);
  let score=0;const signals=[];
  const add=(points,code,label,value)=>{score+=points;signals.push({code,label,value,points});};
  if(failed>calls)invalid.push("failed_7d_exceeds_calls_7d");
  if(lastHour>calls)invalid.push("calls_last_hour_exceeds_calls_7d");
  if(invalid.length)add(20,"RISK_DATA_INCOMPLETE","Données de supervision manquantes ou incohérentes",invalid.length);
  if(expected===0&&variance>0)add(25,"UNEXPLAINED_FINANCIAL_VARIANCE","Écart financier sans base de rapprochement positive",variance);
  if(failureRatio>=.20)add(30,"CALL_FAILURE_RATE_CRITICAL","Taux d'appels en échec élevé",failureRatio);
  else if(failureRatio>=.10)add(20,"CALL_FAILURE_RATE_HIGH","Taux d'appels en échec supérieur au seuil interne",failureRatio);
  else if(failureRatio>=.05)add(8,"CALL_FAILURE_RATE_WATCH","Taux d'appels en échec à surveiller",failureRatio);
  if(surgeRatio>=8)add(25,"TRAFFIC_SURGE_CRITICAL","Volume horaire très supérieur à la moyenne 7 jours",surgeRatio);
  else if(surgeRatio>=3)add(15,"TRAFFIC_SURGE","Pic de trafic inhabituel",surgeRatio);
  if(varianceRatio>=.02)add(25,"FINANCIAL_VARIANCE_CRITICAL","Écart de rapprochement supérieur à 2 %",varianceRatio);
  else if(varianceRatio>=.005)add(12,"FINANCIAL_VARIANCE","Écart de rapprochement supérieur à 0,5 %",varianceRatio);
  if(n(features.service_critical)>0)add(20,"SERVICE_CRITICAL","Incident(s) critique(s) ouvert(s)",n(features.service_critical));
  if(n(features.regulatory_blocking)>0)add(25,"REGULATORY_BLOCKING","Blocage(s) réglementaire(s)",n(features.regulatory_blocking));
  if(n(features.queue_dead_lettered)>0)add(25,"DEAD_LETTER","Tâche(s) en dead-letter",n(features.queue_dead_lettered));
  score=Math.min(100,score);
  const level=score>=70?"critical":score>=40?"high":score>=20?"attention":"healthy";
  return {schema_version:"audiotel-risk/1",score,level,signals,metrics:{calls_7d:calls,failure_ratio:failureRatio,traffic_surge_ratio:surgeRatio,reconciliation_variance_ratio:varianceRatio},data_quality:{complete:invalid.length===0,missing_or_invalid:[...new Set(invalid)],financial_baseline_present:expected>0,traffic_baseline_present:avgHourly>0},privacy:"aggregate_only",mutates_state:false};
}
