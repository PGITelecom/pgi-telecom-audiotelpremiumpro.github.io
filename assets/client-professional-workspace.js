import {permitted,finite,payoutCalendar,customerSignals,advice,csvReport,customerNextAction,exportableMetrics} from "./client-professional-model.js";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nf=v=>finite(v)===null?"N/D":new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1}).format(v);
const money=(v,c)=>finite(v)===null||!c?"N/D":new Intl.NumberFormat("fr-FR",{style:"currency",currency:c}).format(v);
const date=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(v)):"N/D";
let current=null;
function download(m){
 const csv=csvReport(m);if(!csv)return;
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="audiotel-synthese-"+m.period+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function report(m){
 if(!m)return;
 // Dedicated printable document; no account details, script or external requests.
 const w=window.open("","_blank");if(!w)return;
 w.opener=null;
 const values=[["Appels",nf(m.calls)],["Appels décrochés",nf(m.connected)],["Abandons",nf(m.abandoned)],["Minutes facturables",nf(m.minutes)]];
 if(m.finance)values.push(["Montant service TTC",money(m.revenue,m.currency)],["Net HT rapproché/payable/payé des appels",money(m.payout,m.currency)]);
 w.document.title="Audiotel Premium Pro | Synthèse mensuelle";
 const main=w.document.createElement("main");main.style.cssText="font:15px system-ui;color:#172d39;max-width:760px;margin:40px auto;padding:24px";
 main.innerHTML='<h1>Audiotel Premium Pro</h1><h2>Synthèse mensuelle · '+esc(m.period)+' (UTC)</h2><p>Du '+esc(date(m.from))+' au '+esc(date(m.to))+'</p><dl>'+values.map(([k,v])=>'<dt style="font-weight:600;margin-top:12px">'+esc(k)+'</dt><dd style="margin:3px 0 12px">'+esc(v)+'</dd>').join("")+'</dl><p>Synthèse informative des données enregistrées. Ne constitue ni une facture ni une preuve de paiement bancaire. N/D : données non disponibles.</p>';
 const b=w.document.createElement("button");b.type="button";b.textContent="Imprimer / enregistrer en PDF";b.addEventListener("click",()=>w.print());main.append(b);w.document.body.replaceChildren(main);
}
function mount(){
 if(!$("pgi-professional-style")){const css=document.createElement("link");css.id="pgi-professional-style";css.rel="stylesheet";css.href="/assets/professional-workspaces.css";document.head.append(css);}
 let root=$("client-professional-workspace");if(root)return root;
 const anchor=$("client-command-center");if(!anchor)return null;
 root=document.createElement("section");root.id="client-professional-workspace";root.className="pgi-client-pro";root.hidden=true;
 root.innerHTML='<header class="pgi-client-pro-head"><div><p>AUDIOTEL PREMIUM PRO</p><h2>Mon pilotage mensuel</h2><span id="pgi-client-pro-period"></span></div><div class="pgi-client-pro-links"><button class="cp-ghost" type="button" data-pro-action="csv">Synthèse CSV</button><button class="cp-ghost" type="button" data-pro-action="print">Rapport PDF / impression</button></div></header><div class="pgi-client-pro-grid" id="pgi-client-pro-kpis"></div><div class="pgi-client-pro-split"><section id="pgi-pro-finance"><h3>Objectif de reversement net HT</h3><div id="pgi-client-pro-goal"></div><form id="pgi-pro-goal-form"><label for="pgi-pro-goal-input">Objectif mensuel personnel</label><div class="pgi-client-pro-links"><input id="pgi-pro-goal-input" type="number" min="1" max="100000000" step="0.01" required><button type="submit" class="cp-primary">Enregistrer</button><button type="button" class="cp-ghost" data-pro-action="clear">Désactiver</button></div><p class="pgi-pro-status" id="pgi-pro-goal-status" role="status"></p></form><h3>Calendrier des reversements</h3><div id="pgi-client-pro-calendar"></div></section><section><div class="pgi-pro-next" id="pgi-pro-next"></div><h3>Mon centre de notifications</h3><div id="pgi-client-pro-signals"></div><h3>Conseil de pilotage</h3><p id="pgi-client-pro-advice"></p><div class="pgi-client-pro-links"><a href="#client-finance" class="cp-ghost" data-pro-finance-link>Relevés et factures</a><a href="#client-routing" class="cp-ghost" data-pro-routing-link>Mes lignes et routage</a></div></section></div>';
 anchor.insertAdjacentElement("afterend",root);
 root.addEventListener("click",e=>{const action=e.target.closest("[data-pro-action]")?.dataset.proAction;if(action==="csv")download(current?.reportMetrics);else if(action==="print")report(current?.reportMetrics);else if(action==="clear")save(false);});
 $("pgi-pro-goal-form").addEventListener("submit",e=>{e.preventDefault();save(true);});
 return root;
}
async function save(enabled){
 const c=current;if(!c?.canSave||!c.currency)return;
 const value=enabled?finite($("pgi-pro-goal-input").value):null;
 if(enabled&&(value===null||value<1||value>100000000))return;
 const form=$("pgi-pro-goal-form");for(const b of form.querySelectorAll("button,input"))b.disabled=true;
 try{await c.saveGoal({enabled,threshold:value??500,currency:c.currency});if(current?.key===c.key)$("pgi-pro-goal-status").textContent="Préférence enregistrée.";}
 catch{if(current?.key===c.key)$("pgi-pro-goal-status").textContent="Enregistrement impossible.";}
 finally{if(current?.key===c.key)for(const b of form.querySelectorAll("button,input"))b.disabled=!current.canSave;}
}
export function clearProfessional(){
 current=null;const root=$("client-professional-workspace");if(!root)return;
 root.hidden=true;for(const id of ["pgi-client-pro-kpis","pgi-client-pro-calendar","pgi-client-pro-signals","pgi-client-pro-goal","pgi-pro-goal-status","pgi-client-pro-advice","pgi-pro-next"])$(id).textContent="";
 $("pgi-pro-goal-input").value="";
}
export function renderProfessional({data,metrics,prefs,prefsReady,saveGoal,demo,key}){
 const root=mount();if(!root)return;
 const changed=current?.key!==key,currency=data?.tenant?.default_currency||null,finance=permitted(data,"finance.read",demo);
 if(metrics&&!finance)metrics={...metrics,finance:false,revenue:null,payout:null};
 current={key,metrics,reportMetrics:exportableMetrics(metrics,data,demo),currency,saveGoal,canSave:finance&&prefsReady&&!!currency&&!demo};
 root.hidden=false;
 $("pgi-client-pro-period").textContent=metrics?"Mois "+metrics.period+" · UTC · données arrêtées au "+date(metrics.to):(demo?"Démonstration · sélection non comparable":"Synthèse mensuelle indisponible ou en cours d’actualisation");
 for(const b of root.querySelectorAll('[data-pro-action="csv"],[data-pro-action="print"]'))b.disabled=!current.reportMetrics;
 const financialExport=finance&&permitted(data,"finance.export",demo);
 root.querySelector('[data-pro-action="csv"]').textContent=financialExport?"Synthèse CSV":"Activité CSV";
 root.querySelector('[data-pro-action="print"]').textContent=financialExport?"Rapport PDF / impression":"Activité PDF / impression";
 const items=[["Appels enregistrés",nf(metrics?.calls)],["Minutes facturables",nf(metrics?.minutes)]];
 if(finance)items.push(["Net HT rapproché / payable / payé",money(metrics?.payout,currency)]);
 $("pgi-client-pro-kpis").innerHTML=items.map(([a,b])=>'<div class="pgi-client-pro-kpi"><span>'+esc(a)+'</span><strong>'+esc(b)+'</strong></div>').join("");
 $("pgi-pro-finance").hidden=!finance;
 root.querySelector("[data-pro-finance-link]").hidden=!finance;
 root.querySelector("[data-pro-routing-link]").hidden=!permitted(data,"routing.read",demo);
 if(finance){
  const g=prefs?.alerts?.monthly_payout_goal,goal=g?.enabled===true&&g.currency===currency?finite(g.threshold):null,payout=finite(metrics?.payout);
  const pct=goal>0&&payout!==null?Math.max(0,payout/goal*100):null;
  $("pgi-client-pro-goal").innerHTML='<p>'+esc(goal===null?"Aucun objectif synchronisé":money(goal,currency))+'</p>'+(pct===null?'<p>Progression non calculable avec les données disponibles.</p>':'<progress max="100" value="'+Math.min(100,pct)+'" aria-label="Progression de l’objectif"></progress><p>'+esc(nf(pct))+' % du montant cible rapproché ou payable/payé. Ce n’est pas un solde bancaire.</p>');
  const input=$("pgi-pro-goal-input");if(changed||document.activeElement!==input)input.value=goal??"";
  for(const b of $("pgi-pro-goal-form").querySelectorAll("button,input"))b.disabled=!current.canSave;
  if(changed)$("pgi-pro-goal-status").textContent="";
  const calendar=payoutCalendar(data,demo);
  $("pgi-client-pro-calendar").innerHTML=calendar?.length?'<dl>'+calendar.map(r=>'<dt>'+esc(date(r.date))+'</dt><dd>'+esc(money(r.net,r.currency))+' HT · '+esc({payable:"à verser",invoiced:"facturé",reconciled:"rapproché"}[r.status])+'</dd>').join("")+'</dl><small>Échéances enregistrées parmi les relevés chargés, sans garantie de réception bancaire.</small>':'<p>Aucune échéance renseignée dans les relevés disponibles.</p>';
 }else{$("pgi-client-pro-goal").textContent="";$("pgi-client-pro-calendar").textContent="";$("pgi-pro-goal-input").value="";}
 const next=customerNextAction(data,demo);
 $("pgi-pro-next").innerHTML='<h3>Ma prochaine action</h3><b>'+esc(next.title)+'</b><p>'+esc(next.detail)+'</p><a class="cp-ghost" href="#'+esc(next.anchor)+'">Consulter</a>';
 const signals=customerSignals(data,demo);
 $("pgi-client-pro-signals").innerHTML=signals.length?'<ol>'+signals.slice(0,5).map(s=>'<li><b>'+esc(s.kind)+" · "+esc(s.title)+'</b><br>'+esc(s.detail)+'</li>').join("")+'</ol>'+(signals.length>5?'<details><summary>Autres notifications ('+(signals.length-5)+')</summary><ol>'+signals.slice(5).map(s=>'<li>'+esc(s.title)+' : '+esc(s.detail)+'</li>').join("")+'</ol></details>':""):"<p>Aucun signal dans les données accessibles. Ceci ne garantit pas l’absence d’incident.</p>";
 $("pgi-client-pro-advice").textContent=advice(metrics);
 document.dispatchEvent(new Event("pgi:professional-loaded"));
}
