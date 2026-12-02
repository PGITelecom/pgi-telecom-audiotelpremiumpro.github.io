import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {dailyReportScheduleState,buildDailyReportText,collectDailyWholesaleReport,collectDailyWholesaleExceptions} from "../backend/src/daily-report.mjs";

const vercel=JSON.parse(fs.readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
const server=fs.readFileSync(new URL("../backend/server.mjs",import.meta.url),"utf8");
const resend=fs.readFileSync(new URL("../backend/src/resend-email.mjs",import.meta.url),"utf8");
const store=fs.readFileSync(new URL("../backend/src/store-postgres.mjs",import.meta.url),"utf8");

test("daily report schedule follows Europe Paris across summer and winter time",()=>{
  assert.deepEqual(dailyReportScheduleState(new Date("2026-10-08T18:00:00Z")),{date:"2026-10-08",hour:20,should_run:true,retry:false});
  assert.deepEqual(dailyReportScheduleState(new Date("2026-10-08T19:00:00Z")),{date:"2026-10-08",hour:21,should_run:true,retry:true});
  assert.equal(dailyReportScheduleState(new Date("2026-10-08T20:00:00Z")).should_run,false);
  assert.deepEqual(dailyReportScheduleState(new Date("2026-12-08T19:00:00Z")),{date:"2026-12-08",hour:20,should_run:true,retry:false});
  assert.deepEqual(dailyReportScheduleState(new Date("2026-12-08T20:00:00Z")),{date:"2026-12-08",hour:21,should_run:true,retry:true});
});

test("daily report is factual when external read APIs are unavailable",()=>{
  const report=buildDailyReportText("2026-10-08",{service:{created_today:2,open_now:1},mail:{delivered:3},system:{calls_total:4},categories:[{category:"billing",count:1}]});
  assert.match(report,/Bilan PGI Telecom \| 08\/10\/2026/);
  assert.match(report,/Google Search Console : non disponible côté serveur/);
  assert.match(report,/GA4 Data API : non disponible côté serveur/);
  assert.match(report,/Gmail : non disponible côté serveur/);
  assert.equal(report.includes(String.fromCharCode(8212)),false);
});

test("daily report backend uses protected cron and one native idempotency key",()=>{
  assert.ok(vercel.crons.some(x=>x.path==="/api/v1/internal/daily-report/run"&&x.schedule==="0 18,19,20 * * *"));
  assert.match(server,/authorizeCron\(req,config\)/);
  assert.match(server,/runDailyReportCron/);
  assert.match(resend,/idempotency-key/);
  assert.match(resend,/sendDailyReportEmail/);
  assert.match(store,/async dailyReportSnapshot/);
});


test("daily report audit filters use the real timestamp column for both day boundaries",()=>{
  const auditLog=fs.readFileSync(new URL("../database/schema.sql",import.meta.url),"utf8");
  const auditSchema=auditLog.match(/CREATE TABLE audit_log\s*\(([\s\S]*?)\n\);/)?.[1];
  assert.ok(auditSchema,"audit_log schema must be available");
  assert.match(auditSchema,/\boccurred_at\s+timestamptz\b/);
  assert.doesNotMatch(auditSchema,/\bcreated_at\b/);
  const filter=store.match(/FROM audit_log WHERE action='customer\.email\.inbound_resolved'[^\n]*?AS inbound_resolved/)?.[0];
  assert.ok(filter,"daily report audit count query must be present");
  assert.match(filter,/\boccurred_at>=/);
  assert.match(filter,/\boccurred_at</);
  assert.doesNotMatch(filter,/\bcreated_at\b/);
  assert.match(store,/AT TIME ZONE 'Europe\/Paris'/);
});

test("daily telecom monitoring observes existing records and isolates failures",async()=>{
 const sql={unsafe:async query=>{
  if(query.includes("logical_carrier_routes"))return [{active_carrier:"Carrier A",active_connection_state:"active",standby_carrier:null}];
  if(query.includes("direct_sva_number_blocks"))return [{recorded_current_grants:0,inventory_records:0,recorded_current_contracts:0}];
  return [{carrier_name:"Carrier A",expected_ht:"12.30",confirmed_ht:"10.00",recorded_paid_ht:"5.00",technical_cost_ht:"1.00"}];
 }};
 const wholesale=await collectDailyWholesaleReport({readSql:sql});
 assert.equal(wholesale.available,true);
 const report=buildDailyReportText("2026-11-27",{wholesale});
 assert.match(report,/Routes actives enregistrées : 1/);
 assert.match(report,/Routes sans opérateur de secours prêt : 1/);
 assert.match(report,/12\.30 EUR HT/);
 assert.match(report,/ne sont pas nécessairement des impayés échus/);
 const unavailable=await collectDailyWholesaleReport({readSql:{unsafe:async()=>{throw Error("unavailable");}}});
 assert.deepEqual(unavailable,{available:false});
 assert.match(buildDailyReportText("2026-11-27",{wholesale:unavailable}),/Indépendance télécom : données indisponibles/);
});

test("daily report automatically identifies overdue candidates and upcoming expiries without treating them as verified receivables",async()=>{
 const statements=[];
 const store={sql:{unsafe:async query=>{statements.push(query);return query.includes("GROUP BY")?[{carrier_name:"Carrier A",overdue_count:2,oldest_due:"2026-10-01",recorded_outstanding_ht:"125.40"}]:[{carrier_contracts_expiring:1,direct_contracts_expiring:0,grants_expiring:2,incomplete_settlements:3,disputed_settlements:4}];}}};
 const section=await collectDailyWholesaleExceptions(store);
 assert.equal(section.available,true);
 assert.equal(statements.length,2);
 assert.ok(statements.every(q=>q.startsWith("SELECT ")));
 assert.match(statements[0],/confirmed_amount_ht>s.paid_amount_ht/);
 assert.equal(section.data.automatic_collection_authorized,false);
 const report=buildDailyReportText("2026-11-27",{wholesale_exceptions:section});
 assert.match(report,/125\.40 EUR HT/);
 assert.match(report,/Attributions de numérotation à échéance dans les 30 jours : 2/);
 assert.match(report,/Aucun recouvrement ni paiement automatique/);
 assert.deepEqual(await collectDailyWholesaleExceptions({}),{available:false});
});


// The production email path must keep missing evidence distinct from a recorded zero.
import {normalizeReportingData,collectExecutiveReportingData,financialReportLines,REPORTING_SQL} from "../backend/src/executive-reporting-data.mjs";
import {REPORT_SECTIONS,sectionHeading,renderVerticalChart,renderExecutiveReportHtml} from "../backend/src/executive-reporting-html.mjs";
import {previousDailyReportSucceeded} from "../backend/src/daily-report.mjs";
import {buildDailyReportHtml,sendDailyReportEmail} from "../backend/src/resend-email.mjs";

test("executive reporting normalizes bounded ledger and bank data without creating zeros or joining currencies",()=>{
 const date="2026-12-02";
 const r=normalizeReportingData({ledger:[
  {day:"2026-11-30",sales:"10000",charges:"500"},
  {day:"2026-12-01",sales:"0"},
  {day:date,sales:"-250",vat:"-50"}
 ],bank:[{day:date,incoming:"12000",outgoing:null}],active_accounts:2,active_subscriptions:1,conversation_seconds:"60",complaints_open:0,network_open:0},date);
 assert.equal(r.today.sales,-250);
 assert.equal(r.today.vat,-50);
 assert.equal(r.today.charges,null);
 assert.equal(r.today.incoming,12000);
 assert.equal(r.today.outgoing,null);
 assert.equal(r.series7.at(-2).value,0);
 assert.equal(r.series7.at(-3).value,10000);
 assert.equal(r.series7.at(-4).value,null);
 assert.equal(r.series30.length,30);
 assert.equal(r.months.length,12);
 assert.equal(r.months.at(-1).value,10000);
 assert.equal(r.comparisons[0].delta,-10000);
 assert.equal(r.comparisons[0].percent,-100);
 assert.equal(r.comparisons[3].percent,null);
 assert.equal(r.complaints_open,0);
 assert.equal(r.distribution_fee,null);
 assert.match(financialReportLines(r).join("\n"),/Résultat net et marge nette : N\/D/);
 assert.equal(normalizeReportingData({ledger:[{day:date,sales:"12.5"}],bank:[]},date),null);
 assert.equal(normalizeReportingData({ledger:[{day:date},{day:date}],bank:[]},date),null);
 const empty=normalizeReportingData({ledger:[],bank:[]},date);
 assert.equal(empty.today.sales,null);
 assert.ok(empty.months.every(p=>p.value===null));
 assert.equal(empty.active_accounts,null);
});

test("reporting query is one aggregate read in a bounded read-only transaction",async()=>{
 const statements=[];
 const store={readSql:{begin:async(mode,fn)=>{
  assert.equal(mode,"read only");
  return fn({unsafe:async(sql,params)=>{
   statements.push(sql);
   if(sql===REPORTING_SQL){assert.deepEqual(params,["2026-12-02","2025-11-01"]);return [{ledger:[],bank:[],active_accounts:0}];}
   return [];
  }});
 }}};
 const r=await collectExecutiveReportingData(store,"2026-12-02");
 assert.equal(r.active_accounts,0);
 assert.equal(r.today.sales,null);
 assert.equal(statements.length,2);
 assert.match(statements[0],/statement_timeout = '2500ms'/);
 assert.match(REPORTING_SQL,/e\.status IN \('validated','reversal'\)/);
 assert.match(REPORTING_SQL,/e\.currency='EUR' AND l\.currency='EUR'/);
 assert.match(REPORTING_SQL,/reconciliation_state<>'ignored'/);
 assert.doesNotMatch(REPORTING_SQL,/\b(INSERT|UPDATE|DELETE|ALTER|DROP)\b/i);
 assert.equal(await collectExecutiveReportingData({},"2026-12-02"),null);
 assert.equal(await collectExecutiveReportingData(store,"2026-02-31"),null);
});

test("executive renderer has eleven sections, escapes hostile strings and displays zero / N/D faithfully",()=>{
 const snapshot={service:{open_now:0,critical_open:1,created_today:2,resolved_today:1},system:{calls_total:3,calls_connected:1,tenants_created:0},mail:{delivered:0},categories:[{category:"<script>alert(1)</script>",count:1}],reporting:normalizeReportingData({ledger:[],bank:[]}, "2026-12-02")};
 const text=buildDailyReportText("2026-12-02",snapshot);
 const html=buildDailyReportHtml(text,{reportSnapshot:snapshot,reportDate:"2026-12-02"});
 for(let i=0;i<REPORT_SECTIONS.length;i++){assert.ok(text.includes(sectionHeading(i)));assert.ok(html.includes(sectionHeading(i).replaceAll("'","&#39;")));}
 assert.match(html,/AUDIOTEL PREMIUM PRO \| PGI TELECOM/);
 assert.match(html,/#10243D/);
 assert.match(html,/#805AD5/);
 assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 assert.doesNotMatch(html,/<script|<iframe|<img|https?:\/\//i);
 assert.match(html,/N\/D/);
 assert.match(html,/Tickets critiques/);
 assert.match(html,/height="\d+"/);
 assert.match(html,/N\/D : aucune donnée exploitable pour ce graphique/);
 assert.match(text,/Tickets ouverts : 0/);
 assert.match(text,/Google Search Console : non disponible côté serveur/);
 assert.ok(Buffer.byteLength(html,"utf8")<95000);
});

test("vertical bars use a common zero baseline and do not render missing values as bars",()=>{
 const html=renderVerticalChart({title:"<img src=x>",points:[{label:"A",value:20},{label:"B",value:-10},{label:"C",value:0},{label:"D",value:null}],period:"Jour",source:"Neon",unit:"EUR",color:'x" onclick="bad'});
 assert.match(html,/&lt;img src=x&gt;/);
 assert.doesNotMatch(html,/<img|onclick=/);
 assert.match(html,/bgcolor="#3976B8" height="62"/);
 assert.match(html,/bgcolor="#B42318" height="31"/);
 assert.match(html,/N\/D/);
 assert.equal((html.match(/bgcolor="#(?:3976B8|B42318)" height=/g)||[]).length,2);
 const monthly=renderExecutiveReportHtml("Rapport mensuel\n"+sectionHeading(6)+"\nDonnées consolidées",{kind:"monthly",customMetrics:[{label:"CA",value:"1 250 EUR",source:"Grand livre"}],customCharts:[{section:6,title:"Mois",points:[{label:"Nov.",value:1250}],unit:"EUR",period:"Novembre",source:"Neon"}]});
 assert.match(monthly,/Rapport mensuel/);
 assert.match(monthly,/1 250 EUR/);
 assert.match(monthly,/Mois/);
 assert.match(monthly,/height="62"/);
});

test("21h fallback skips only a recorded successful 20h execution for the same day",async()=>{
 const store={readSql:{begin:async(mode,fn)=>fn({unsafe:async(sql,params)=>{
  if(sql.startsWith("SELECT")){assert.deepEqual(params,["daily_report:2026-12-02T19:success"]);return [{ok:1}];}
  return [];
 }})}};
 assert.equal(await previousDailyReportSucceeded(store,new Date("2026-12-02T19:00:00Z")),false);
 assert.equal(await previousDailyReportSucceeded(store,new Date("2026-12-02T20:00:00Z")),true);
 assert.equal(await previousDailyReportSucceeded({readSql:{begin:async()=>{throw Error("unavailable");}}},new Date("2026-12-02T20:00:00Z")),false);
});

test("Resend keeps original recipient, sender, report key and envelope, with new HTML only for daily reports",async()=>{
 const old=globalThis.fetch;
 let request;
 globalThis.fetch=async(url,options)=>{request={url,options,body:JSON.parse(options.body)};return {ok:true,json:async()=>({id:"synthetic-report"})};};
 try{
  const snapshot={system:{tenants_created:0},service:{open_now:0}};
  const subject="Bilan PGI Telecom | 02/12/2026";
  const text=buildDailyReportText("2026-12-02",snapshot);
  const r=await sendDailyReportEmail({resendApiKey:"test-value-not-a-secret",transactionalDomain:"example.test",transactionalFromName:"PGI Telecom",resendTimeoutMs:1000},{to:"director@example.test",subject,text,idempotencyKey:"bilan-pgi-2026-12-02",reportSnapshot:snapshot,reportDate:"2026-12-02"});
  assert.equal(r.message_id,"synthetic-report");
  assert.deepEqual(request.body.to,["director@example.test"]);
  assert.equal(request.body.from,"PGI Telecom <notifications@example.test>");
  assert.equal(request.body.subject,subject);
  assert.equal(request.body.headers["X-PGI-Report"],"daily");
  assert.equal(request.options.headers["idempotency-key"],"bilan-pgi-2026-12-02");
  assert.match(request.body.html,/Synthèse de direction/);
  assert.match(request.body.text,/Objectif|objectif/);
 }finally{globalThis.fetch=old;}
});


import {localLinePng,localPiePng,buildLocalReportImages} from "../backend/src/executive-reporting-png.mjs";
import {inflateSync} from "node:zlib";
test("local PNGs are valid, bounded, and generated only from meaningful data",()=>{
 assert.equal(localLinePng([{value:null},{value:1},{value:null}]),null);
 assert.equal(localLinePng([{value:0},{value:0}]),null);
 assert.equal(localPiePng(0,0),null);
 assert.equal(localPiePng(5,3),null);
 const line=localLinePng([{value:-120},{value:100},{value:null},{value:0}]),pie=localPiePng(2,3);
 for(const png of [line,pie]){
  assert.ok(Buffer.isBuffer(png));
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),600);
  assert.equal(png.readUInt32BE(20),190);
  assert.ok(png.length<200000);
  const size=png.readUInt32BE(33);
  assert.equal(png.subarray(37,41).toString(),"IDAT");
  assert.equal(inflateSync(png.subarray(41,41+size)).length,(600*3+1)*190);
 }
 const snapshot={system:{calls_total:3,calls_connected:2},reporting:{series30:[{label:"01/12",value:1200},{label:"02/12",value:2000}]}};
 const images=buildLocalReportImages(snapshot,"2026-12-02");
 assert.equal(images.attachments.length,2);
 for(const a of images.attachments){
  assert.equal(a.content_type,"image/png");
  assert.deepEqual([...Buffer.from(a.content,"base64").subarray(0,8)],[137,80,78,71,13,10,26,10]);
 }
 const html=renderExecutiveReportHtml("Bilan\n"+sectionHeading(5)+"\nAppels : 3",{snapshot,date:"2026-12-02",inlineImages:images.images});
 assert.match(html,/src="cid:pgi-call-mix"/);
 assert.match(html,/src="cid:pgi-ca-history"/);
 assert.match(html,/Connectés : 2/);
 assert.equal(buildLocalReportImages({system:{calls_total:0,calls_connected:0}}).attachments.length,0);
});
