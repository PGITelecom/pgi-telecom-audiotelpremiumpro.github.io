import {randomUUID} from "node:crypto";
import {createPortabilityQueueHandlers} from "./portability-automation.mjs";
import {createOutboundPortabilityQueueHandlers} from "./outbound-portability-automation.mjs";

// Vercel API instances do not run the permanent workers. Reuse the same
// durable claims, provider fences and retry machinery, never a parallel path.
export async function runCustomerOperationsCron({store,config,handlers,clock=Date.now}={}){
 if(config?.mode!=="production"||config?.processRole!=="api")return {ok:true,skipped:true,reason:"worker_role_not_applicable"};
 if(!["acquireWorkerLease","releaseWorkerLease","claimWork","completeWork","failWork","scanPortabilityAutomation","scanOutboundPortabilityAutomation"].every(k=>typeof store?.[k]==="function"))return {ok:false,skipped:true,reason:"queue_unavailable"};
 const owner=randomUUID(),key="customer_operations_cron",start=clock();
 if(!await store.acquireWorkerLease(key,owner,180))return {ok:true,skipped:true,reason:"already_running"};
 const result={ok:true,skipped:false,processed:0,retried:0,dead_lettered:0,lease_lost:0,scan_errors:0};
 try{
  const scans=[["portability","scanPortabilityAutomation"],["portability_outbound","scanOutboundPortabilityAutomation"]];
  const active=handlers||{...createPortabilityQueueHandlers({store,config}),...createOutboundPortabilityQueueHandlers({store,config})};
  for(const [,scan] of scans){try{await store[scan](20);}catch{result.scan_errors++;}}
  // Only claim one item at a time. Stop starting new work after 20 seconds;
  // the existing operator request timeout is at most 30 seconds. A durable
  // lease outlives that window. Never forcibly interrupt an in-flight POST.
  for(let round=0;round<3;round++){
   let found=false;
   for(const [queue] of scans){
    if(clock()-start>=20000)break;
    if(typeof active[queue]!=="function")continue;
    const items=await store.claimWork(queue,owner,1,120);
    if(!items.length)continue;
    found=true;const item=items[0];
    try{
     await active[queue](item,{store,config,ownerId:owner});
     await store.completeWork(item.id,owner);
     result.processed++;
    }catch(error){
     if(error?.code==="WORK_LEASE_LOST"){result.lease_lost++;continue;}
     // Do not store raw carrier responses or sensitive provider errors.
     try{
      const failure=await store.failWork(item.id,owner,"PORTABILITY_WORK_REVIEW_REQUIRED",60);
      if(failure?.state==="dead_lettered")result.dead_lettered++;else result.retried++;
     }catch(e){if(e?.code==="WORK_LEASE_LOST")result.lease_lost++;else throw e;}
    }
   }
   if(!found||clock()-start>=20000)break;
  }
  result.ok=result.scan_errors===0&&result.lease_lost===0;
  return result;
 }finally{try{await store.releaseWorkerLease(key,owner);}catch{/* Lease expires automatically. */}}
}

// All figures are internal operational counts, not a promise of service dates.
export async function collectCustomerOperations(store){
 if(typeof store?.readSql?.begin!=="function")return null;
 try{return await store.readSql.begin("read only",async tx=>{
  await tx.unsafe("SET LOCAL statement_timeout = '2500ms'");
  const [r]=await tx.unsafe(`
  WITH boundaries AS (
   SELECT date_trunc('day',now() AT TIME ZONE 'Europe/Paris') AS today,
    date_trunc('week',now() AT TIME ZONE 'Europe/Paris') AS week,
    date_trunc('month',now() AT TIME ZONE 'Europe/Paris') AS month,
    date_trunc('year',now() AT TIME ZONE 'Europe/Paris') AS year
  ), account_counts AS (
   SELECT count(*)::int AS total_accounts,
    count(*) FILTER (WHERE status='active')::int AS active_accounts,
    count(*) FILTER (WHERE created_at >= (b.today AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_today,
    count(*) FILTER (WHERE created_at >= ((b.today-interval '1 day') AT TIME ZONE 'Europe/Paris') AND created_at < (b.today AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_yesterday,
    count(*) FILTER (WHERE created_at >= ((b.today-interval '6 days') AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_7d,
    count(*) FILTER (WHERE created_at >= (b.week AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_week,
    count(*) FILTER (WHERE created_at >= ((b.week-interval '7 days') AT TIME ZONE 'Europe/Paris') AND created_at < (b.week AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_last_week,
    count(*) FILTER (WHERE created_at >= (b.month AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_month,
    count(*) FILTER (WHERE created_at >= ((b.month-interval '1 month') AT TIME ZONE 'Europe/Paris') AND created_at < (b.month AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_last_month,
    count(*) FILTER (WHERE created_at >= (b.year AT TIME ZONE 'Europe/Paris'))::int AS new_accounts_year
   FROM tenants CROSS JOIN boundaries b WHERE tenant_type='customer' AND created_at<=now()
  )
  SELECT account_counts.*,
   (SELECT count(*)::int FROM tenant_portability_requests p JOIN tenants t ON t.id=p.tenant_id WHERE t.tenant_type<>'internal' AND p.status NOT IN ('ported','rejected','cancelled')) AS open_ports,
   (SELECT count(*)::int FROM tenant_portability_requests p JOIN tenants t ON t.id=p.tenant_id WHERE t.tenant_type<>'internal' AND p.status NOT IN ('ported','rejected','cancelled') AND p.automation_state IN ('action_required','failed')) AS blocked_ports,
   (SELECT count(*)::int FROM tenant_portability_requests p JOIN tenants t ON t.id=p.tenant_id WHERE t.tenant_type<>'internal' AND p.status NOT IN ('ported','rejected','cancelled') AND p.scheduled_at<now()) AS missed_scheduled_ports,
   (SELECT count(*)::int FROM tenant_portability_requests p JOIN tenants t ON t.id=p.tenant_id WHERE t.tenant_type<>'internal' AND p.status='ported' AND p.completed_at>=now()-interval '30 days') AS completed_ports_30d,
   (SELECT round(avg(extract(epoch FROM (p.completed_at-p.created_at))/3600)::numeric,1)::text FROM tenant_portability_requests p JOIN tenants t ON t.id=p.tenant_id WHERE t.tenant_type<>'internal' AND p.status='ported' AND p.completed_at>=now()-interval '30 days' AND p.completed_at>=p.created_at) AS mean_port_hours_30d,
   (SELECT count(*)::int FROM work_queue WHERE queue_name IN ('portability','portability_outbound') AND completed_at IS NULL AND failed_at IS NULL AND dead_lettered_at IS NULL AND available_at<=now()) AS due_work,
   (SELECT count(*)::int FROM work_queue WHERE queue_name IN ('portability','portability_outbound') AND dead_lettered_at IS NOT NULL AND dead_lettered_at>=now()-interval '30 days') AS dead_letters_30d,
   (SELECT count(*)::int FROM carrier_connections WHERE purpose='api' AND state IN ('ready','active')) AS recorded_api_connections,
   (SELECT count(*)::int FROM tenants WHERE tenant_type<>'internal' AND status='pending') AS pending_accounts,
   (SELECT count(*)::int FROM tenants t WHERE t.tenant_type<>'internal' AND t.status='pending' AND NOT EXISTS (SELECT 1 FROM tenant_kyc_profiles k WHERE k.tenant_id=t.id AND k.status='verified')) AS pending_kyc
   FROM account_counts
  `);
  if(!r)return null;
  const keys=["open_ports","blocked_ports","missed_scheduled_ports","completed_ports_30d","due_work","dead_letters_30d","recorded_api_connections","pending_accounts","pending_kyc"];
  if(keys.some(k=>!Number.isSafeInteger(r[k])||r[k]<0))return null;
  const accountKeys=["total_accounts","active_accounts","new_accounts_today","new_accounts_yesterday","new_accounts_7d","new_accounts_week","new_accounts_last_week","new_accounts_month","new_accounts_last_month","new_accounts_year"];
  return {...Object.fromEntries(keys.map(k=>[k,r[k]])),...Object.fromEntries(accountKeys.filter(k=>Number.isSafeInteger(r[k])&&r[k]>=0).map(k=>[k,r[k]])),mean_port_hours_30d:typeof r.mean_port_hours_30d==="string"&&/^\d+\.\d$/.test(r.mean_port_hours_30d)?r.mean_port_hours_30d:null};
 });}catch{return null;}
}
export function customerOperationsLines(r){
 if(!r)return ["Portabilité et ouverture : données indisponibles.",""];
 return ["Portabilité et ouverture | suivi interne automatique",
  "Dossiers ouverts : "+r.open_ports+" ; bloqués : "+r.blocked_ports+" ; dates planifiées dépassées : "+r.missed_scheduled_ports,
  "Portages terminés sur 30 jours : "+r.completed_ports_30d+" ; durée moyenne constatée : "+(r.mean_port_hours_30d===null?"N/D":r.mean_port_hours_30d+" h"),
  "Travaux échus : "+r.due_work+" ; mises en anomalie sur 30 jours : "+r.dead_letters_30d,
  "Connexions API déclarées prêtes : "+r.recorded_api_connections+" (recette opérateur non déduite)",
  "Comptes en attente : "+r.pending_accounts+" ; KYC non vérifié : "+r.pending_kyc,
  "Aucune mise en service sans validations obligatoires.",""];
}
