function n(v){
  if(typeof v!=="number"&&!(typeof v==="string"&&/^\d+(?:\.\d+)?$/.test(v)))return null;
  const x=Number(v);return Number.isFinite(x)&&x>=0?x:null;
}
export function assessOperationalSlo(features={}){
  const regionsTotal=n(features.regions_total),regionsReady=n(features.regions_ready);
  const regionKnown=Number.isSafeInteger(regionsTotal)&&Number.isSafeInteger(regionsReady)&&regionsTotal>0&&regionsReady<=regionsTotal;
  const regionTarget=regionKnown?Math.min(2,regionsTotal):null;
  const upper=(key,label,target,input)=>{const value=n(input);return {key,label,target,value,pass:value===null?null:value<=target};};
  const objectives=[
    upper("cdr_freshness","Fraîcheur CDR ≤ 300 s",300,features.cdr_lag_seconds),
    upper("queue_age","File de travail ≤ 120 s",120,features.queue_oldest_seconds),
    upper("dead_letter","Aucune dead-letter",0,features.queue_dead_lettered),
    upper("critical_incidents","Aucun incident critique ouvert",0,features.service_critical),
    upper("resolution_overdue","Aucune résolution SLA dépassée",0,features.resolution_overdue),
    {key:"region_resilience",label:"Régions prêtes",target:regionTarget,value:regionsReady,pass:regionKnown?regionsReady>=regionTarget:null}
  ];
  const score=Math.round(100*objectives.filter(x=>x.pass===true).length/objectives.length);
  const critical=objectives.some(x=>x.pass===false&&["dead_letter","critical_incidents","region_resilience"].includes(x.key));
  const unknown=objectives.filter(x=>x.pass===null).map(x=>x.key);
  return {schema_version:"audiotel-slo/1",score,state:critical?"critical":(score===100?"healthy":"burning"),objectives,evidence_complete:unknown.length===0,unknown_objectives:unknown,api_availability:{target_percent:99.9,measurement:"prometheus_burn_rate",current_percent:null},note:"La disponibilité API réelle reste mesurée par Prometheus ; les objectifs non mesurés ne sont jamais considérés satisfaits.",mutates_state:false};
}
