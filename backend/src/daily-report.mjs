import {sendDailyReportEmail} from "./resend-email.mjs";
import {collectExecutiveReportingData,financialReportLines,numeric,money} from "./executive-reporting-data.mjs";
import {sectionHeading} from "./executive-reporting-html.mjs";
import {wholesaleIndependenceSnapshot} from "./wholesale-independence.mjs";
import {collectWholesaleExceptions} from "./wholesale-exceptions.mjs";
import {collectDailyRevenueAssurance,revenueAssuranceLines} from "./daily-revenue-assurance.mjs";
import {coordinateDailyIntelligence,intelligenceReportLines} from "./intelligence-engine.mjs";
import {persistIntelligenceReview} from "./intelligence-journal.mjs";
import {competitiveDailyLines} from "./competitive-intelligence.mjs";
import {collectCustomerOperations,customerOperationsLines} from "./customer-operations-cron.mjs";
import {collectAutonomySources,sourceObservations,attachAutonomyObservations,autonomyOutcomeLines} from "./autonomous-source-observations.mjs";
import {collectAutonomousTraffic,coordinateAutonomousAxes,mergeAutonomousJournal,autonomousAxesLines} from "./autonomous-competitive-operations.mjs";

const TZ="Europe/Paris";
const RUN_HOURS=new Set([20,21]);

function parisParts(now=new Date()){
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return {date:values.year+"-"+values.month+"-"+values.day,hour:Number(values.hour)};
}
function frDate(iso){
  const [y,m,d]=String(iso).split("-");
  return d+"/"+m+"/"+y;
}
function n(value){if(value==null||value===""||typeof value==="boolean")return "N/D";const x=Number(value);return Number.isSafeInteger(x)&&x>=0?x:"N/D";}
function unavailable(label){return label+" : non disponible côté serveur pour le moment.";}

export function dailyReportScheduleState(now=new Date()){
  const p=parisParts(now);
  return {...p,should_run:RUN_HOURS.has(p.hour),retry:p.hour===21};
}

// Isolate the telecom section so a missing source never prevents the existing report.
export async function collectDailyWholesaleReport(store){
  try{
    const data=await wholesaleIndependenceSnapshot(store);
    return {available:true,data};
  }catch{
    return {available:false};
  }
}
function wholesaleReportLines(section){
  if(section?.available!==true)return ["Indépendance télécom : données indisponibles, aucune estimation substituée.",""];
  const data=section.data,resources=data.resource_records||{},routes=data.logical_routes||[],finance=data.carrier_finance||[];
  const result=[
    "Indépendance télécom | données PGI enregistrées",
    "Blocs ARCEP enregistrés avec attribution en cours de validité : "+(resources.recorded_current_grants??"N/D"),
    "Contrats d'interconnexion enregistrés en cours de validité : "+(resources.recorded_current_contracts??"N/D"),
    "Numéros en inventaire : "+(resources.inventory_records??"N/D"),
    "Routes actives enregistrées : "+routes.filter(x=>x.active_carrier&&x.active_connection_state==="active").length,
    "Routes sans opérateur de secours prêt : "+routes.filter(x=>!x.standby_carrier||!["ready","active","standby"].includes(x.standby_connection_state)).length,
    "Flux EUR sur les 30 derniers jours (100 groupes maximum) :"
  ];
  if(!finance.length)result.push("Aucun appel EUR enregistré sur cette période.");
  for(const row of finance){
    const label=String(row.carrier_name||"Opérateur non identifié").replace(/[\r\n\t]/g," ").slice(0,120);
    const money=v=>typeof v==="string"&&/^-?\d+(?:\.\d+)?$/.test(v)?v+" EUR HT":"N/D";
    result.push(label+" | attendus : "+money(row.expected_ht)+" | confirmés : "+money(row.confirmed_ht)+" | marqués payés : "+money(row.recorded_paid_ht)+" | coût technique : "+money(row.technical_cost_ht));
  }
  result.push("Contrôle documentaire : ces états ne prouvent ni un encaissement bancaire ni une autorisation réglementaire. Les différences ne sont pas nécessairement des impayés échus.","");
  return result;
}

export async function collectDailyWholesaleExceptions(store){
  try{return {available:true,data:await collectWholesaleExceptions(store)};}
  catch{return {available:false};}
}
function wholesaleExceptionLines(section){
  if(section?.available!==true)return ["Échéances et règlements opérateurs : données indisponibles.",""];
  const data=section.data,counts=data.expiry_and_review_counts||{},overdue=data.overdue_candidates||[];
  const result=[
    "Surveillance automatique des échéances télécom",
    "Contrats opérateurs à échéance dans les 30 jours : "+(counts.carrier_contracts_expiring??"N/D"),
    "Contrats d'interconnexion directe à échéance dans les 30 jours : "+(counts.direct_contracts_expiring??"N/D"),
    "Attributions de numérotation à échéance dans les 30 jours : "+(counts.grants_expiring??"N/D"),
    "Relevés EUR incomplets à contrôler : "+(counts.incomplete_settlements??"N/D"),
    "Relevés EUR en litige : "+(counts.disputed_settlements??"N/D")
  ];
  if(!overdue.length)result.push("Aucun candidat de règlement en retard répondant aux critères du contrôle.");
  for(const row of overdue){
    const carrier=String(row.carrier_name||"Opérateur non identifié").replace(/[\r\n\t]/g," ").slice(0,120);
    const amount=typeof row.recorded_outstanding_ht==="string"&&/^\d+(?:\.\d+)?$/.test(row.recorded_outstanding_ht)?row.recorded_outstanding_ht+" EUR HT":"N/D";
    result.push(carrier+" : "+row.overdue_count+" échéance(s) à vérifier | solde enregistré "+amount+" | plus ancienne échéance "+row.oldest_due);
  }
  result.push("Contrôler les encaissements bancaires et justificatifs avant toute réclamation. Aucun recouvrement ni paiement automatique.","");
  return result;
}

export function buildDailyReportText(date,snapshot={}){
 const service=snapshot.service||{},mail=snapshot.mail||{},system=snapshot.system||{},r=snapshot.reporting||{};
 const cats=Array.isArray(snapshot.categories)?snapshot.categories:null;
 const categoryText=cats===null?"N/D":cats.length?cats.map(x=>String(x.category||"other")+" "+n(x.count)).join(", "):"aucune";
 const critical=n(service.critical_open),late=n(service.first_response_overdue),resolvedLate=n(service.resolution_overdue);
 const alerts=[];
 if(typeof critical==="number"&&critical>0)alerts.push("[CRITICAL] Prioriser les "+critical+" tickets critiques ouverts.");
 if(typeof late==="number"&&late>0)alerts.push("[HIGH] Traiter les premières réponses en retard : "+late+".");
 if(typeof resolvedLate==="number"&&resolvedLate>0)alerts.push("[HIGH] Examiner les résolutions en retard : "+resolvedLate+".");
 if(r.today?.sales==null)alerts.push("[HIGH] Compléter les preuves comptables avant d'évaluer le chiffre d'affaires et la rentabilité.");
 if(r.active_accounts==null)alerts.push("Comptes actifs : N/D ; couverture à vérifier.");
 const lines=[
  "Bilan PGI Telecom | "+frDate(date),"",
  sectionHeading(0),
  "Période : journée civile "+frDate(date)+" Europe/Paris, provisoire à la génération. Les stocks sont observés au moment du rapport.",
  "Bilan opérationnel de secours : ce rapport ne remplace pas le rapport de direction consolidé de la tâche planifiée.",
  "Chiffre d'affaires HT comptabilisé : "+money(r.today?.sales),
  "Résultat net mensuel : N/D ; objectif net de 15 000 EUR/mois non mesurable sans preuve.",
  "Comptes créés : "+n(system.tenants_created)+" | actifs : "+n(r.active_accounts),
  "Tickets ouverts : "+n(service.open_now)+" | critiques : "+critical,
  ...alerts,
  "",
  sectionHeading(1),
  "Tickets créés : "+n(service.created_today),
  "Tickets résolus ou fermés : "+n(service.resolved_today),
  "Tickets ouverts : "+n(service.open_now),
  "Tickets en attente client : "+n(service.waiting_customer),
  "Premières réponses en retard : "+late,
  "Résolutions en retard : "+resolvedLate,
  "Emails entrants rattachés automatiquement à un dossier : "+n(mail.inbound_resolved),
  "Source : Neon, tickets et événements PGI enregistrés.",
  "",
  sectionHeading(2),
  "Tickets critiques ouverts : "+critical,
  "Catégories actives : "+categoryText,
  "Réclamations et litiges ouverts enregistrés : "+n(r.complaints_open),
  "Réclamations et litiges résolus ou fermés ce jour : "+n(r.complaints_resolved),
  "Satisfaction client : N/D ; source des dossiers : Neon / tenant_relation_cases.",
  "Les tickets résolus ne démontrent pas à eux seuls la satisfaction client.",
  "",
  sectionHeading(3),
  "Clients créés : "+n(system.tenants_created)+" (comptes non internes, pas nécessairement clients payants).",
  "Comptes actifs non internes : "+n(r.active_accounts),
  "Abonnements externes actifs en cours de validité : "+n(r.active_subscriptions),
  ...customerOperationsLines(snapshot.customer_operations),
  "",
  sectionHeading(4),
  ...wholesaleReportLines(snapshot.wholesale),
  ...wholesaleExceptionLines(snapshot.wholesale_exceptions),
  "",
  sectionHeading(5),
  "Plateforme",
  "Appels : "+n(system.calls_total),
  "Appels connectés : "+n(system.calls_connected),
  "Minutes de conversation enregistrées : "+numeric(r.conversation_seconds==null?null:r.conversation_seconds/60),
  "Événements en attente dans l outbox : "+n(system.outbox_pending),
  "Incidents réseau non résolus : "+n(r.network_open),
  "Incidents réseau résolus ce jour : "+n(r.network_resolved),
  "Disponibilité et SLA mesurés : N/D ; source des incidents réseau : Neon / telecom_incidents.",
  "Emails transactionnels PGI",
  "Créés : "+n(mail.created),
  "Acceptés ou envoyés : "+n(mail.accepted_or_sent),
  "Livrés : "+n(mail.delivered),
  "Échecs ou rebonds : "+n(mail.failed_or_bounced),
  ...competitiveDailyLines(snapshot),
  "",
  sectionHeading(6),
  ...financialReportLines(snapshot.reporting),
  ...revenueAssuranceLines(snapshot.revenue_assurance),
  ...autonomyOutcomeLines(snapshot.intelligence),
  "",
  sectionHeading(7),
  "Données externes",
  "HubSpot : les tickets PGI restent synchronisés lorsque l intégration CRM est configurée. Ce bilan de secours utilise Neon comme source opérationnelle.",
  unavailable("Google Search Console"),
  unavailable("GA4 Data API"),
  unavailable("Gmail"),
  "Trafic du site et conversions : N/D ; compléter dans le rapport consolidé.",
  "",
  sectionHeading(8),
  "Veille ARCEP et télécoms générale : analyse juridique de fond N/D dans ce bilan de secours. Les observations automatisées figurent au plan d'action. Horizon de suivi 2030, non date de fin.",
  "",
  sectionHeading(9),
  "Obligations réglementaires PGI : calendrier juridique et échéances confirmées à consolider dans la tâche planifiée ; horizon de suivi 2060, non date de fin.",
  "Aucune observation automatique de source ne vaut validation juridique.",
  "",
  sectionHeading(10),
  ...alerts,
  ...intelligenceReportLines(snapshot.intelligence),
  ...autonomousAxesLines(snapshot.autonomous_axes),
  "Note : ce bilan de secours est volontairement factuel. Il ne remplace aucune donnée externe indisponible et n invente aucun chiffre.",
  "PGI Telecom",
  "Audiotel Premium Pro"
 ];
 return lines.join("\n");
}

// The existing executive job journal confirms a successful 20h execution.
// A missing/unavailable record never suppresses the 21h fallback.
export async function previousDailyReportSucceeded(store,now){
 if(dailyReportScheduleState(now).retry!==true||typeof store?.readSql?.begin!=="function")return false;
 const hour=new Date(Math.floor(now.getTime()/3600000)*3600000-3600000).toISOString().slice(0,13);
 try{return await store.readSql.begin("read only",async tx=>{
  await tx.unsafe("SET LOCAL statement_timeout = '1000ms'");
  const rows=await tx.unsafe("SELECT 1 FROM audit_log WHERE entity_type='executive_job' AND entity_id=$1 AND action='platform.executive.job' AND details->>'job'='daily_report' AND details->>'status'='success' LIMIT 1",["daily_report:"+hour+":success"]);
  return rows.length===1;
 });}catch{return false;}
}

export async function runDailyReportCron({store,config,now=new Date()}){
  const schedule=dailyReportScheduleState(now);
  if(!config?.dailyReportEnabled)return {ok:true,skipped:true,reason:"disabled",...schedule};
  if(!schedule.should_run)return {ok:true,skipped:true,reason:"outside_paris_window",...schedule};
  if(!config?.transactionalEmailEnabled||!config?.resendApiKey)return {ok:false,skipped:true,reason:"resend_not_ready",...schedule};
  const recipient=String(config.dailyReportRecipient||"").trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))return {ok:false,skipped:true,reason:"recipient_not_configured",...schedule};
  if(!store||typeof store.dailyReportSnapshot!=="function")return {ok:false,skipped:true,reason:"snapshot_unavailable",...schedule};
  if(await previousDailyReportSucceeded(store,now))return {ok:true,skipped:true,reason:"prior_run_confirmed",...schedule};
  const snapshot=await store.dailyReportSnapshot({date:schedule.date});
  const [wholesale,wholesaleExceptions,revenueAssurance,reporting]=await Promise.all([collectDailyWholesaleReport(store),collectDailyWholesaleExceptions(store),collectDailyRevenueAssurance(store,now),collectExecutiveReportingData(store,schedule.date)]);
  const customerOperations=await collectCustomerOperations(store);
  let intelligence=null,autonomousAxes=null;
  try{intelligence=coordinateDailyIntelligence({date:schedule.date,revenue:revenueAssurance,exceptions:wholesaleExceptions,wholesale});}catch{/* Isolate this optional section from the existing report. */}
  try{
    const [traffic,sources]=await Promise.all([collectAutonomousTraffic(store,revenueAssurance),collectAutonomySources({store,date:schedule.date,now,config})]);
    autonomousAxes=coordinateAutonomousAxes({date:schedule.date,snapshot,revenue:revenueAssurance,exceptions:wholesaleExceptions,wholesale,traffic,sourceReviews:sourceObservations(sources,wholesaleExceptions)});
    if(intelligence)intelligence=attachAutonomyObservations(mergeAutonomousJournal(intelligence,autonomousAxes),sources,revenueAssurance);
  }catch{/* Preserve the existing daily report if the optional review fails. */}
  if(intelligence){
    const journal=await persistIntelligenceReview(store,intelligence);
    intelligence={...intelligence,persistent_journal_written:journal.persisted,persistent_journal_status:journal.status};
  }
  const subject="Bilan PGI Telecom | "+frDate(schedule.date);
  const reportSnapshot={...snapshot,reporting,wholesale,wholesale_exceptions:wholesaleExceptions,revenue_assurance:revenueAssurance,intelligence,autonomous_axes:autonomousAxes,customer_operations:customerOperations};
  const text=buildDailyReportText(schedule.date,reportSnapshot);
  const key="bilan-pgi-"+schedule.date;
  const result=await sendDailyReportEmail(config,{to:recipient,subject,text,idempotencyKey:key,reportSnapshot,reportDate:schedule.date});
  return {ok:!!result.message_id,skipped:false,date:schedule.date,hour:schedule.hour,retry:schedule.retry,idempotency_key:key,message_id:result.message_id||null,...(result.message_id?{}:{reason:"resend_acceptance_unconfirmed"})};
}
