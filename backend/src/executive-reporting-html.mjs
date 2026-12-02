// Email-native BI layout. No images, external requests, JavaScript or CSS
// charts requiring a browser. Text and numeric values remain visible in Outlook.
import {money,numeric,REPORT_SOURCE} from "./executive-reporting-data.mjs";
const C=Object.freeze({navy:"#10243D",blue:"#3976B8",green:"#18794E",orange:"#B45309",red:"#B42318",purple:"#805AD5",grey:"#667085",pale:"#F3F6FA",border:"#DCE3EB"});
export const REPORT_SECTIONS=Object.freeze([
 "Synthèse de direction",
 "Service client et demandes entrantes",
 "Réclamations, litiges et satisfaction client",
 "Activité commerciale et développement",
 "Opérateurs, fournisseurs et partenariats",
 "Technique, sécurité et disponibilité",
 "Finance, chiffre d'affaires, trésorerie et rentabilité",
 "Visibilité, marketing et performance digitale",
 "Veille générale ARCEP et télécoms, horizon 2030",
 "Obligations réglementaires à venir pour PGI Telecom, horizon 2060",
 "Plan d'action et décisions à prendre"
]);
const sectionColors=[C.navy,C.blue,C.orange,C.blue,C.purple,C.red,C.green,C.blue,C.purple,C.orange,C.navy];
export const sectionHeading=i=>String(i+1).padStart(2,"0")+" | "+REPORT_SECTIONS[i];
const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const safeNum=v=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER?v:null;
const p=(s,color=C.grey)=>'<p style="font-size:12px;line-height:1.45;color:'+color+';margin:8px 0">'+esc(s)+'</p>';
const td=(s,style="")=>'<td style="'+style+'">'+s+'</td>';
const table=(body,extra="")=>'<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" '+extra+' style="width:100%;border-collapse:collapse;table-layout:fixed">'+body+'</table>';
const row=s=>'<tr>'+s+'</tr>';
function tile(label,value,source,color){
 const actual=value==null?"N/D":String(value);
 return td(table(row(td(esc(actual), "font-size:25px;line-height:1.15;font-weight:bold;color:"+(actual==="N/D"?C.grey:color)+";padding:11px 9px 3px"))+row(td(esc(label),"font-size:13px;font-weight:bold;color:"+C.navy+";padding:0 9px 3px"))+row(td(esc(source),"font-size:11px;color:"+C.grey+";padding:0 9px 10px")), 'bgcolor="#F3F6FA"'),"width:50%;vertical-align:top;padding:4px");
}
function pairedTiles(tiles){let out="";for(let i=0;i<tiles.length;i+=2)out+=row(tiles.slice(i,i+2).join("")+(i+1===tiles.length?td("","width:50%"):""));return table(out);}
function bar(value,max,color){
 const h=value!==null&&value>0?Math.max(1,Math.round(value/max*62)):0;
 return h?'<table role="presentation" align="center" width="54%" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="'+color+'" height="'+h+'" style="height:'+h+'px;font-size:1px;line-height:1px">&nbsp;</td></tr></table>':"";
}
// Signed vertical bars. A real negative value is drawn below zero, missing
// values remain N/D with no bar, and a recorded zero is printed explicitly.
export function renderVerticalChart({title,points,unit,period,source,format=numeric,color=C.blue}){
 color=Object.values(C).includes(color)?color:C.blue;
 const values=(Array.isArray(points)?points:[]).slice(0,31).map(x=>({label:String(x?.label??"").slice(0,24),value:safeNum(x?.value)}));
 const visible=values.filter(x=>x.value!==null);
 let html='<div style="margin:15px 0 19px"><h3 style="color:'+C.navy+';font-size:15px;line-height:1.3;margin:0 0 4px">'+esc(title)+'</h3>'+p(period+" | Unité : "+unit);
 if(!visible.length)return html+p("N/D : aucune donnée exploitable pour ce graphique.")+p("Source : "+source)+"</div>";
 const max=Math.max(1,...visible.map(x=>Math.abs(x.value)));
 const hasNegative=visible.some(x=>x.value<0);
 // At most six columns per row group: readable on a narrow phone.
 for(let i=0;i<values.length;i+=6){
  const group=values.slice(i,i+6);
  const cells=fn=>group.map(x=>td(fn(x),'width:'+100/group.length+'%;text-align:center;vertical-align:bottom;padding:2px;font-size:10px;overflow-wrap:anywhere')).join("");
  const numbers=row(cells(x=>'<strong style="color:'+(x.value===null?C.grey:x.value<0?C.red:color)+'">'+esc(x.value===null?"N/D":format(x.value))+'</strong>'));
  const above=row(group.map(x=>td(bar(x.value===null?null:Math.max(0,x.value),max,color),"height:65px;vertical-align:bottom;border-bottom:1px solid "+C.grey+";padding:2px")).join(""));
  const below=hasNegative?row(group.map(x=>td(bar(x.value===null?null:Math.max(0,-x.value),max,C.red),"height:65px;vertical-align:top;padding:2px")).join("")):"";
  const labels=row(cells(x=>esc(x.label)));
  html+=table(numbers+above+below+labels);
 }
 return html+p("Légende : barres "+(color===C.green?"vertes":"colorées")+" = valeurs positives ; rouge sous zéro = valeurs négatives ; zéro = valeur enregistrée ; N/D = non disponible. Échelle commune : "+format(max)+" en valeur absolue.")+p("Source : "+source)+"</div>";
}
function reportCharts(snapshot={},date=""){
 const s=snapshot.service||{},m=snapshot.mail||{},t=snapshot.system||{},r=snapshot.reporting||{},x=r.today||{};
 const period="Journée "+date+" (provisoire à la génération)";
 const point=(label,value)=>({label,value:safeNum(value)});
 const charts=[];
 const add=(section,title,points,unit,period,source,format=numeric,color=C.blue)=>charts.push({section,title,points,unit,period,source,format,color});
 add(1,"Tickets et traitement", [point("Créés",s.created_today),point("Résolus",s.resolved_today)],"tickets",period,"Neon / tenant_service_incidents");
 add(2,"Dossiers ouverts, critiques et en retard", [point("Ouverts",s.open_now),point("Critiques",s.critical_open),point("Réponse retard",s.first_response_overdue),point("Résolution retard",s.resolution_overdue)],"tickets","Stock au moment de la génération (catégories non exclusives)","Neon / tenant_service_incidents",numeric,C.orange);
 add(2,"Réclamations et litiges enregistrés",[point("Ouverts",r.complaints_open),point("Résolus",r.complaints_resolved)],"dossiers","Ouverts à la génération ; résolus ou fermés ce jour","Neon / tenant_relation_cases",numeric,C.orange);
 add(3,"Nouveaux comptes, comptes actifs et abonnements",[point("Créés",t.tenants_created),point("Actifs",r.active_accounts),point("Abonnements",r.active_subscriptions)],"comptes / abonnements","Créations du jour ; stocks à la génération","Neon / tenants et abonnements externes");
 add(5,"Incidents réseau enregistrés",[point("Non résolus",r.network_open),point("Résolus",r.network_resolved)],"incidents","Ouverts à la génération ; résolus ce jour","Neon / telecom_incidents",numeric,C.orange);
 add(5,"Trafic téléphonique enregistré",[point("Appels",t.calls_total),point("Connectés",t.calls_connected)],"appels",period,"Neon / calls (ensemble des appels enregistrés)");
 add(5,"Durée de conversation enregistrée",[point("Minutes",r.conversation_seconds==null?null:r.conversation_seconds/60)],"minutes",period,"Neon / calls, appels connectés uniquement");
 add(5,"Envois transactionnels",[point("Créés",m.created),point("Livrés",m.delivered),point("Échecs",m.failed_or_bounced)],"e-mails",period,"Neon / transactional_email_deliveries");
 add(6,"Chiffre d'affaires HT comptabilisé du jour",[point("Jour",x.sales)],"EUR HT",period,REPORT_SOURCE,money,C.green);
 add(6,"Chiffre d'affaires HT enregistré | 7 jours",r.series7||[],"EUR HT","7 jours calendaires incluant le jour courant provisoire",REPORT_SOURCE,money,C.green);
 add(6,"Chiffre d'affaires HT enregistré | 30 jours",r.series30||[],"EUR HT","30 jours calendaires incluant le jour courant provisoire",REPORT_SOURCE,money,C.green);
 add(6,"Chiffre d'affaires HT enregistré | 12 mois",r.months||[],"EUR HT","12 mois civils révolus, montants comptabilisés disponibles",REPORT_SOURCE,money,C.green);
 add(6,"Crédits et débits bancaires importés",[point("Crédits",x.incoming),point("Débits",x.outgoing)],"EUR",period,"Neon / platform_bank_transactions, mouvements non ignorés",money,C.green);
 add(6,"Commissions et reversements enregistrés",[point("Commission HT",r.distribution_fee),point("Reversement HT",r.distribution_payout),point("Marqué payé HT",r.payout_marked_paid)],"EUR HT","Distributions dont la période se termine ce jour ; paiement marqué ce jour, sans preuve bancaire","Neon / tenant_revenue_distributions",money,C.purple);
 const rev=snapshot.revenue_assurance;
 const toAmount=v=>typeof v==="string"&&/^-?\d+(?:\.\d{1,6})?$/.test(v)&&Number.isFinite(Number(v))&&Math.abs(Number(v))<=Number.MAX_SAFE_INTEGER?Number(v):null;
 add(6,"Contributions d'appels évaluables (pas le bénéfice net)",[point("Positives",toAmount(rev?.gross_positive_contribution_ht)),point("Négatives",toAmount(rev?.gross_negative_contribution_ht)===null?null:-toAmount(rev.gross_negative_contribution_ht)),point("Nettes",toAmount(rev?.net_contribution_ht))],"EUR HT",rev?.from_utc&&rev?.to_utc?rev.from_utc+" à "+rev.to_utc:"Fenêtre fixe de 24 h, fin à 20 h Paris","Neon / assurance des revenus",v=>money(v*100),C.green);
 add(6,"Résultat net et marge nette",[],"EUR net / %","Période du rapport","Grand livre et rapprochement bancaire incomplets");
 add(6,"Objectif net mensuel : 15 000 EUR",[],"EUR net","Mois courant","Résultat net personnel non vérifié");
 add(7,"Trafic web et conversions",[],"visites / conversions","Période du rapport","GA4 Data API et Search Console non disponibles dans ce bilan de secours");
 return charts;
}
function renderLine(line,i){
 const split=line.indexOf(" : "),alert=/^\[(CRITICAL|HIGH)\]/.test(line),unknown=/\bN\/D\b|indisponible/i.test(line);
 let value=split>0&&split<120?'<strong>'+esc(line.slice(0,split))+' :</strong> '+esc(line.slice(split+3)):esc(line);
 return row(td(value,"padding:7px 8px;line-height:1.45;font-size:13px;overflow-wrap:anywhere;word-break:break-word;background:"+(i%2?"#FFFFFF":C.pale)+";border-bottom:1px solid "+C.border+";color:"+(alert?C.red:unknown?C.grey:C.navy)));
}
export function renderExecutiveReportHtml(text,{snapshot={},date="",kind="daily",customCharts=null,customMetrics=null,inlineImages=[]}={}){
 const lines=String(text).split(/\r?\n/),title=lines.shift()||"Rapport interne";
 const sections=REPORT_SECTIONS.map(()=>[]);let section=0;
 for(const line of lines){
  const h=REPORT_SECTIONS.findIndex((_,i)=>line===sectionHeading(i));
  if(h>=0){section=h;continue;}
  if(line.trim())sections[section].push(line);
 }
 const s=snapshot.service||{},t=snapshot.system||{},r=snapshot.reporting||{},m=snapshot.mail||{};
 const defaultTiles=[
  tile("CA HT comptabilisé",money(r.today?.sales),"Grand livre EUR",C.green),
  tile("Résultat net mensuel",null,"Non établi",C.green),
  tile("Comptes créés",safeNum(t.tenants_created),"Neon | jour courant",C.blue),
  tile("Comptes actifs",safeNum(r.active_accounts),"Neon | stock",C.blue),
  tile("Tickets ouverts",safeNum(s.open_now),"Neon | stock",C.orange),
  tile("Tickets critiques",safeNum(s.critical_open),"Neon | stock",s.critical_open>0?C.red:C.navy),
  tile("Appels connectés",safeNum(t.calls_connected),"Neon | jour courant",C.blue),
  tile("E-mails livrés",safeNum(m.delivered),"Neon | transactionnels",C.green)
 ];
 const tiles=pairedTiles(Array.isArray(customMetrics)?customMetrics.slice(0,12).map(x=>tile(String(x.label??""),x.value,String(x.source??""),Object.values(C).includes(x.color)?x.color:C.navy)):defaultTiles);
 const charts=Array.isArray(customCharts)?customCharts.slice(0,24).filter(x=>Number.isInteger(x.section)&&x.section>=0&&x.section<11).map(x=>({...x,color:Object.values(C).includes(x.color)?x.color:C.blue,format:typeof x.format==="function"?x.format:numeric})):kind==="daily"?reportCharts(snapshot,date):[];
 const images=Array.isArray(inlineImages)?inlineImages.filter(x=>["pgi-ca-history","pgi-call-mix"].includes(x?.id)&&[5,6].includes(x.section)):[];
 const renderImage=x=>'<div style="margin:15px 0"><h3 style="font-size:15px;color:'+C.navy+'">'+esc(x.title)+'</h3>'+p(x.period)+'<img src="cid:'+x.id+'" width="600" alt="'+esc(x.title)+'" style="width:100%;max-width:600px;height:auto;display:block;border:0">'+p(x.legend)+p(x.values)+p("Source : "+x.source)+'</div>';
 const body=sections.map((rows,i)=>{
  const heading='<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"><tr><td bgcolor="'+sectionColors[i]+'" style="background:'+sectionColors[i]+';color:#FFFFFF;font-size:16px;font-weight:bold;line-height:1.35;padding:12px">'+esc(sectionHeading(i))+'</td></tr></table>';
  return '<div style="margin:20px 0">'+heading+(i===0?tiles:"")+table((rows.length?rows:["N/D : aucune donnée vérifiée pour cette rubrique."]).map(renderLine).join(""))+charts.filter(x=>x.section===i).map(renderVerticalChart).join("")+images.filter(x=>x.section===i).map(renderImage).join("")+'</div>';
 }).join("");
 return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title></head><body style="margin:0;padding:0;background:#E9EEF4;color:'+C.navy+';font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#E9EEF4"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:680px;background:#FFFFFF"><tr><td bgcolor="'+C.navy+'" style="background:'+C.navy+';color:#FFFFFF;padding:24px 18px"><div style="font-size:12px;letter-spacing:1px;font-weight:bold">AUDIOTEL PREMIUM PRO | PGI TELECOM</div><h1 style="font-size:25px;line-height:1.25;margin:12px 0 8px">'+esc(title)+'</h1><div style="font-size:14px">Direction générale | '+(kind==="monthly"?"Rapport mensuel":"Bilan opérationnel de secours")+'</div></td></tr><tr><td style="padding:12px">'+body+'</td></tr><tr><td bgcolor="'+C.navy+'" style="background:'+C.navy+';color:#FFFFFF;padding:16px;text-align:center;font-size:12px">PGI Telecom | Audiotel Premium Pro<br>Rapport interne confidentiel. Sources et périmètres précisés. N/D ne signifie jamais zéro.</td></tr></table></td></tr></table></body></html>';
}
