import {renderWebsiteVisibility,clearWebsiteVisibility} from "./executive-visibility.js";
import {startCockpitFreshness} from "./cockpit-freshness.js";
import {engineSection,actionDescription} from "./executive-engine-view.js";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const number=v=>v==null||v===""||!Number.isFinite(Number(v))?"N/D":new Intl.NumberFormat("fr-FR").format(Number(v));
const money=(v,c)=>v==null||v===""||!Number.isFinite(Number(v))?"N/D":new Intl.NumberFormat("fr-FR",{style:"currency",currency:c||"EUR"}).format(Number(v));
const date=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(new Date(v)):"N/D";
const labels={profit:"Rentabilité",cash:"Trésorerie",disputes:"Litiges",retention:"Fidélisation",sales:"Commercial",offer:"Offres",healing:"Résilience",network:"Réseau",fraud:"Anomalies",recovery:"Restauration",connector:"Connecteurs",customer:"Performance client",support:"Support",regulatory:"Conformité",competition:"Concurrence"};
const displaySource=s=>labels[String(s||"").replace(/^auto_/,"")]||String(s||"").replaceAll("_"," ");
const priorities={critical:"Critique",high:"Élevée",warning:"Attention",medium:"Moyenne",normal:"Normale",low:"Faible",info:"Information"};
let snapshot=null,pending=false,lastRead=0,epoch=0,context=null;
// Optional presentation module: a load or voice failure must never interrupt the
// existing executive synthesis, customer operations or dashboard refresh.
let assistantModule=null,assistantLoad=null,assistantCurrent=null;
function resetDirection(hide=false){
 assistantCurrent=null;try{if(hide)assistantModule?.clearDirection();else assistantModule?.invalidateDirection();}catch{}
}
function updateDirection(root,c,s){
 if(c?.assistantAuthorized!==true||c.demo){resetDirection(true);return;}
 assistantCurrent={root,c,s};
 const drawAssistant=()=>{try{if(assistantCurrent&&assistantModule)assistantModule.renderDirectionAssistant(assistantCurrent.root,assistantCurrent.c,assistantCurrent.s);}catch{}};
 if(assistantModule){drawAssistant();return;}
 if(!assistantLoad)assistantLoad=import("./executive-assistant.js").then(m=>{assistantModule=m;drawAssistant();}).catch(()=>{assistantLoad=null;});
}

const keys=["ca","margin","cash","mrr","clients","ports"];
const storageKey="pgi-executive-visible-v1";
function choices(){try{const a=JSON.parse(localStorage.getItem(storageKey));if(Array.isArray(a))return keys.filter(k=>a.includes(k));}catch{}return keys;}
function save(a){try{localStorage.setItem(storageKey,JSON.stringify(a));}catch{}}
function mount(){
 if(!$("pgi-professional-style")){const css=document.createElement("link");css.id="pgi-professional-style";css.rel="stylesheet";css.href="/assets/professional-workspaces.css";document.head.append(css);}
 let root=$("executive-workspace");if(root)return root;
 const anchor=$("view-overview");if(!anchor)return null;
 root=document.createElement("section");root.id="executive-workspace";root.className="pgi-exec";root.hidden=true;
 root.innerHTML='<header class="pgi-exec-head"><div><p>PGI TELECOM · DIRECTION</p><h2>Synthèse de pilotage</h2><span id="pgi-exec-context"></span></div><button type="button" class="secondary-btn" data-exec-refresh>Actualiser la synthèse</button></header><div class="pgi-exec-grid" id="pgi-exec-kpis"></div><details class="pgi-exec-details"><summary>Personnaliser les indicateurs</summary><div id="pgi-exec-settings"></div><small>Préférences enregistrées sur cet appareil.</small></details><div class="pgi-exec-split"><section><h3>Priorités opérationnelles et économiques</h3><div id="pgi-exec-priorities" aria-live="polite"></div><button type="button" class="secondary-btn" data-exec-view="wholesale">Plateforme SVA</button></section><section><h3>Automatisations et supervision</h3><div id="pgi-exec-jobs"></div><button type="button" class="secondary-btn" data-exec-view="system">Supervision complète</button></section></div><details class="pgi-exec-details" id="pgi-engine-details"><summary>État des quinze moteurs et historique économique</summary><div id="pgi-exec-engines"></div></details><nav class="pgi-exec-links" aria-label="Raccourcis direction"><button type="button" class="secondary-btn" data-exec-view="finance">Finance</button><button type="button" class="secondary-btn" data-exec-view="accounting">Comptabilité</button><button type="button" class="secondary-btn" data-exec-view="carriers">Opérateurs</button></nav>';
 anchor.prepend(root);
 root.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-exec-refresh"))refresh(true);else if(b.dataset.execView)window.dispatchEvent(new CustomEvent("pgi:command",{detail:{id:"view-"+b.dataset.execView}}));});
 root.addEventListener("change",e=>{if(e.target.matches("[data-exec-key]")){save([...root.querySelectorAll("[data-exec-key]:checked")].map(x=>x.value));draw();}});
 return root;
}
export function executiveMetrics(c,s){
 const m=c?.metrics||{},o=s?.operations,currency=c?.currency||"EUR",financial=c?.fresh===true&&!m.mixedCurrency;
 return [
 ["ca","Montant service TTC",financial?money(m.ca,currency):"N/D","Période et marché sélectionnés"],
 ["margin","Contribution télécom",financial?money(m.margin,currency):"N/D","Avant charges générales et impôts"],
 ["cash","Trésorerie bancaire","N/D","Solde bancaire authentifié non disponible"],
 ["mrr","Revenus récurrents","N/D","Montant contractuel à consolider"],
 ["clients","Comptes en attente",number(o?.pending_accounts),"Tous marchés · comptes enregistrés"],
 ["ports","Portabilités ouvertes",number(o?.open_ports),"Tous marchés · dossiers enregistrés"]
 ];
}
function draw(){
 const root=mount();if(!root||!context?.authorized)return;
 root.hidden=false;const s=snapshot,o=s?.operations,j=s?.journal,selected=choices(),metrics=executiveMetrics(context,s);
 updateDirection(root,context,s);
 if(context.demo)clearWebsiteVisibility(root);else renderWebsiteVisibility(root,s?.visibility);
 $("pgi-exec-context").textContent=context.demo?"Démonstration":("Période : "+context.period+" · "+(context.market||"Tous marchés")+" · synchronisation "+date(context.syncedAt));
 $("pgi-exec-kpis").innerHTML=metrics.filter(x=>selected.includes(x[0])).map(x=>'<div class="pgi-exec-kpi"><span>'+esc(x[1])+'</span><strong>'+esc(x[2])+'</strong><small>'+esc(x[3])+'</small></div>').join("")||"<p>Aucun indicateur sélectionné.</p>";
 const settings=$("pgi-exec-settings");if(!settings.contains(document.activeElement))settings.innerHTML=metrics.map(x=>'<label><input type="checkbox" data-exec-key value="'+esc(x[0])+'" '+(selected.includes(x[0])?"checked":"")+'> '+esc(x[1])+'</label>').join("");
 const tasks=j?.tasks||[];
 const ops=o?'<p>'+esc(number(o.blocked_ports))+' portabilité(s) bloquée(s) · '+esc(number(o.pending_kyc))+' KYC à vérifier · '+esc(number(o.missed_scheduled_ports))+' date(s) dépassée(s).</p>':"<p>Données opérationnelles indisponibles.</p>";
 const taskRow=t=>{const action=actionDescription(t);return '<li><b>'+esc(priorities[t.priority]||t.priority)+' · '+esc(displaySource(t.source))+'</b><p>'+esc(action.label)+'. '+esc(action.detail)+'</p><button class="secondary-btn" data-exec-view="'+esc(action.view)+'" type="button">Examiner</button></li>';};
 const block=$("pgi-exec-priorities");
 if(!block.contains(document.activeElement))block.innerHTML=ops+(j?'<p>Revue enregistrée le '+esc(date(j.recorded_at))+' · '+esc(number(tasks.length))+' signal(s). Ce journal ne confirme pas une exécution externe.</p>'+ (tasks.length?'<ol>'+tasks.slice(0,5).map(taskRow).join("")+'</ol>':'<p>Aucun signal enregistré dans cette revue.</p>')+(tasks.length>5?'<details><summary>Autres signaux ('+(tasks.length-5)+')</summary><ol>'+tasks.slice(5).map(taskRow).join("")+'</ol></details>':""):"<p>Journal d’intelligence non disponible ou non encore alimenté.</p>");
 const engine=$("pgi-exec-engines");if(!engine.contains(document.activeElement)){const open=engine.querySelector("details")?.open;engine.innerHTML=engineSection(s);if(open&&engine.querySelector("details"))engine.querySelector("details").open=true;}
 const jobText=(key)=>{const j=s?.execution_evidence?.jobs?.[key];return "Dernière réussite : "+date(j?.success)+" · dernier échec : "+date(j?.failed)+" · dernière exécution ignorée : "+date(j?.skipped);};
 $("pgi-exec-jobs").innerHTML=(s?'<dl><dt>Comptabilité</dt><dd>'+esc(s.schedules.accounting)+'<br>'+esc(jobText("accounting"))+'</dd><dt>Portabilité</dt><dd>'+esc(s.schedules.portability)+'<br>'+esc(jobText("portability"))+'</dd><dt>Bilan quotidien</dt><dd>'+esc(s.schedules.daily_report)+'<br>'+esc(jobText("daily_report"))+'<br>Journal : '+esc(date(s.execution_evidence.daily_report_journal_at))+'</dd></dl>':"<p>Historique non disponible.</p>")+'<p>La supervision distingue les réussites constatées des horaires programmés. Historique collecté sur sept jours.</p>'+(o?'<p>API opérateurs déclarées prêtes : '+esc(number(o.recorded_api_connections))+' · délai moyen des portages terminés sur 30 jours : '+esc(o.mean_port_hours_30d??"N/D")+' h.</p>':"");
}
async function refresh(force=false){
 if(!context?.authorized||context.demo||pending||(!force&&Date.now()-lastRead<120000))return;
 pending=true;lastRead=Date.now();const run=epoch;
 try{
  const base=String(window.PGI_CONFIG?.apiBaseUrl||"").replace(/\/$/,"");
  if(!base)throw Error("API unavailable");
  const res=await fetch(base+"/platform/executive-workspace",{credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(6000)});
  if(res.status===401||res.status===403){if(run===epoch&&context){context={...context,assistantAuthorized:false};resetDirection(true);}throw Error("API unavailable");}
  if(!res.ok)throw Error("API unavailable");
  const value=await res.json();if(value.schema_version!=="pgi-executive-workspace/1")throw Error("Invalid response");
  if(run===epoch)snapshot=value;
 }catch{if(run===epoch)snapshot=null;}finally{pending=false;if(run===epoch)draw();}
}
export function renderExecutiveWorkspace(c){
 if(!c.authorized){resetDirection(true);epoch++;snapshot=null;lastRead=0;context=null;const root=$("executive-workspace");if(root){root.hidden=true;clearWebsiteVisibility(root);for(const id of ["pgi-exec-kpis","pgi-exec-priorities","pgi-exec-jobs","pgi-exec-engines"])$(id).textContent="";}return;}
 context=c;draw();refresh();
}

if(typeof window!=="undefined"){window.addEventListener("pgi:dir-stale",()=>resetDirection());startCockpitFreshness(()=>context);}
