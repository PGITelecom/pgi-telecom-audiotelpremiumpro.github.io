// Private direction cockpit: read-only, local analysis and local French voice.
// The existing authenticated cockpit is the only data source. No AI API,
// third-party request, autonomous action, persistence or additional job.
const labels={today:"Aujourd’hui","7d":"Sept derniers jours",week:"Cette semaine",month:"Ce mois",year:"Cette année",custom:"Période personnalisée"};
const num=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))?Number(v):null;
const n=v=>num(v)===null?"non disponible":new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(num(v));
const dt=v=>v&&Number.isFinite(new Date(v).getTime())?new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(new Date(v)):"non disponible";
const money=(v,c)=>{if(num(v)===null||!/^[A-Z]{3}$/.test(c||""))return "non disponible";try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:c}).format(num(v));}catch{return "non disponible";}};
const fresh=(stamp,now,max=150000)=>stamp&&Number.isFinite(new Date(stamp).getTime())&&now-new Date(stamp).getTime()>=-5000&&now-new Date(stamp).getTime()<=max;
const text=(v)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const count=(v)=>Number.isSafeInteger(v)&&v>=0?v:null;
function visibleJob(j){
  if(!j)return " Aucun résultat enregistré.";
  const rows=[["success","réussite"],["failed","échec"],["skipped","passage ignoré"]].filter(([key])=>j[key]&&Number.isFinite(Date.parse(j[key]))).sort((a,b)=>Date.parse(j[b[0]])-Date.parse(j[a[0]]));
  return rows.length?" Dernier résultat : "+rows[0][1]+" le "+dt(j[rows[0][0]])+".":" Aucun résultat enregistré.";
}
export function buildDirectionReport(c,s,now=Date.now()){
  if(c?.assistantAuthorized!==true||c.demo)return null;
  const scope=c.assistantScope,raw=c.assistantStats||{};
  const scopeOK=scope&&scope.period===c.period&&(scope.market||null)===(c.market||null)&&scope.from&&scope.to;
  const statsOK=Boolean(c.fresh&&scopeOK&&fresh(c.syncedAt,now));
  const operational=Boolean(s?.schema_version==="pgi-executive-workspace/1"&&fresh(s.generated_at,now));
  const o=operational?s.operations:null, j=operational?s.journal:null, jobs=operational?s.execution_evidence?.jobs:null;
  const period=labels[c.period]||"Période sélectionnée";
  const head="Audiotel Premium Pro. "+period+". Marché : "+(c.market||"tous marchés")+". "+(statsOK?"Données télécom synchronisées le "+dt(c.syncedAt)+".":"Données télécom non disponibles ou à actualiser.");
  const groups={activite:[],finance:[],clients:[],supervision:[],priorites:[]};
  const fin=statsOK&&raw.mixed_currency===false&&num(raw.currency_count)===1;
  if(statsOK){
    groups.activite.push("Appels enregistrés : "+n(raw.calls_total)+". Appels aboutis : "+n(raw.calls_connected)+". Appels abandonnés : "+n(raw.calls_abandoned)+". Appels en échec : "+n(raw.calls_failed)+".","Minutes facturables : "+n(raw.billable_minutes)+". Taux de réponse : "+(num(raw.asr_percent)===null?"non disponible":n(raw.asr_percent)+" %")+".");
    if(num(raw.calls_total)>0&&num(raw.calls_abandoned)>0&&num(raw.calls_abandoned)/num(raw.calls_total)>=.12)groups.priorites.push("Examiner les temps d’attente et les abandons : "+n(num(raw.calls_abandoned)/num(raw.calls_total)*100)+" % des appels enregistrés.");
    if(num(raw.calls_total)>0&&num(raw.calls_failed)>0&&num(raw.calls_failed)/num(raw.calls_total)>=.08)groups.priorites.push("Contrôler la qualité des routes opérateurs : "+n(num(raw.calls_failed)/num(raw.calls_total)*100)+" % des appels enregistrés sont en échec.");
    if(fin&&num(raw.estimated_margin_ht)!==null&&num(raw.estimated_margin_ht)<0)groups.priorites.push("Vérifier la contribution négative et les coûts télécom de la période.");
    if(fin){
      groups.finance.push("Montant des services TTC : "+money(raw.generated_revenue_ttc,raw.currency)+". Contribution télécom HT : "+money(raw.estimated_margin_ht,raw.currency)+", avant charges générales et impôts.","Reversements HT attendus : "+money(raw.expected_payout_ht,raw.currency)+". Confirmés : "+money(raw.confirmed_payout_ht,raw.currency)+". Payés : "+money(raw.paid_payout_ht,raw.currency)+".");
    }else groups.finance.push("Montants non consolidés : aucune addition de devises ou de valeurs absentes.");
  }else{
    groups.activite.push("Les agrégats de la période ne sont pas disponibles. Actualisez le cockpit.");
    groups.finance.push("Les montants de la période ne sont pas disponibles.");
  }
  groups.finance.push("Trésorerie bancaire et revenus récurrents : non disponibles dans les données vérifiées de ce cockpit.");
  if(o){
    groups.clients.push("Tous marchés, situation actuelle : "+n(count(o.pending_accounts))+" comptes en attente, "+n(count(o.pending_kyc))+" dossiers KYC à vérifier, "+n(count(o.open_ports))+" portabilités ouvertes, dont "+n(count(o.blocked_ports))+" bloquées et "+n(count(o.missed_scheduled_ports))+" avec date planifiée dépassée.","Sur les trente derniers jours : "+n(count(o.completed_ports_30d))+" portages terminés. Durée moyenne constatée : "+(num(o.mean_port_hours_30d)===null?"non disponible":n(o.mean_port_hours_30d)+" heures")+".");
    if(count(o.blocked_ports)>0||count(o.missed_scheduled_ports)>0)groups.priorites.push("Priorité : examiner les portabilités bloquées ou les dates dépassées dans la plateforme SVA.");
    if(count(o.pending_kyc)>0)groups.priorites.push("Vérifier les dossiers KYC avant mise en service.");
    if(count(o.due_work)>0)groups.priorites.push("Examiner les "+n(o.due_work)+" travaux échus dans la supervision.");
  }else groups.clients.push("Comptes et portabilités : données opérationnelles indisponibles.");
  groups.clients.push("Les nouveaux clients et prospects acquis pendant la période ne sont pas mesurés par ces compteurs.");
  if(operational){
    for(const [key,label] of [["accounting","Comptabilité"],["portability","Portabilité"],["daily_report","Bilan quotidien"]])groups.supervision.push(label+"."+visibleJob(jobs?.[key]));
    if(o)groups.supervision.push("Connexions API opérateurs déclarées prêtes : "+n(count(o.recorded_api_connections))+". Travaux échus : "+n(count(o.due_work))+". Mises en anomalie en trente jours : "+n(count(o.dead_letters_30d))+".");
    if(j&&Array.isArray(j.tasks)){
      const serious=j.tasks.filter(t=>t.priority==="critical"||t.priority==="high").length;
      groups.priorites.push("Dernière revue enregistrée le "+dt(j.recorded_at)+". "+n(j.tasks.length)+" signaux, dont "+n(serious)+" de priorité élevée ou critique. Examiner le journal des moteurs ci-dessous.");
    }else groups.priorites.push("Journal des priorités indisponible.");
  }else groups.supervision.push("Supervision et preuves d’exécution indisponibles. Actualisez la synthèse.");
  if(!groups.priorites.length)groups.priorites.push("Aucune priorité supplémentaire ne peut être déduite des données disponibles.");
  const titles={activite:"Activité télécom",finance:"Finance et reversements",clients:"Clients et portabilité",supervision:"Automatisations et supervision",priorites:"Priorités de direction"};
  const all=[head,...Object.keys(titles).flatMap(k=>[titles[k]+".",...groups[k]])];
  return {head,groups,titles,all,scopeOK:statsOK,operational};
}
export function answerDirection(question,c,s,now=Date.now()){
  const report=buildDirectionReport(c,s,now);
  if(!report)return ["Les données de direction ne sont pas accessibles."];
  const q=text(question);
  // Do not silently substitute the selected period for one explicitly requested.
  const explicit=/\bhier\b|mois dernier|semaine derniere/.test(q)?"custom":/aujourd.hui|ce jour/.test(q)?"today":/7 jours|sept jours/.test(q)?"7d":/cette semaine/.test(q)?"week":/ce mois|mois en cours/.test(q)?"month":/cette annee/.test(q)?"year":null;
  if(explicit&&explicit!==c.period)return ["Choisissez "+(labels[explicit]||"la période demandée")+" dans les filtres du cockpit, puis reposez votre question."];
  if(explicit==="custom")return ["Choisissez précisément les dates demandées dans le filtre personnalisé. Le bilan ne devine jamais les dates."];
  if(/\b(bilan|resume|synthese|global)\b/.test(q))return report.all;
  const selected=[];
  if(/appel|minute|trafic|abandon|reponse|activite|reseau/.test(q))selected.push("activite");
  if(/chiffre|revenu|finance|euros|marge|benefice|reversement|paiement|ca\b|tresorerie|rentabilite/.test(q))selected.push("finance");
  if(/client|compte|dossier|prospect|portabilit|kyc|commercial/.test(q))selected.push("clients");
  if(/webhook|stripe/.test(q))return [report.head,"Le statut de livraison des webhooks Stripe ne figure pas dans ces agrégats. Consultez les événements Stripe pour vérifier leurs réponses HTTP."];
  if(/automatis|supervis|operateur|connecteur|cron|incident|service/.test(q))selected.push("supervision");
  if(/priorit|faire|action|probleme|risque|amelior|urgence|conseil/.test(q))selected.push("priorites");
  if(!selected.length)return ["Je peux analyser l’activité télécom, la finance, les clients et portabilités, les automatisations ou les priorités. Précisez le sujet."];
  return [report.head,...selected.flatMap(k=>[report.titles[k]+".",...report.groups[k]])];
}
export function createDirectionVoice(engine,Utterance,onStatus=()=>{}){
  let job=null,pending=null,run=0,mode="idle",timer=null,listener=null;
  const status=(state,message)=>{mode=state;onStatus(state,message);};
  const voices=()=>{try{return engine?.getVoices()||[];}catch{return [];}};
  const fr=v=>/^fr(?:[-_]|$)/i.test(String(v?.lang));
  const select=(list,local)=>list.find(v=>(!local||v.localService===true)&&/^fr[-_]fr$/i.test(v.lang))||list.find(v=>(!local||v.localService===true)&&fr(v));
  const clearWait=()=>{clearTimeout(timer);timer=null;if(listener){engine?.removeEventListener?.("voiceschanged",listener);listener=null;}};
  const stop=(message="Lecture arrêtée.")=>{const own=!!job;job=null;pending=null;++run;clearWait();if(own)try{engine.cancel();}catch{}status("idle",message);};
  function next(){
    if(!job)return;
    const j=job;if(j.index>=j.parts.length){job=null;status("idle","Lecture terminée.");return;}
    const r=++run,base=j.offset,u=new Utterance(j.parts[j.index].slice(base));if(j.voice)u.voice=j.voice;u.lang=String(j.voice?.lang||"fr-FR").replace(/_/g,"-");u.rate=.85;
    const current=()=>run===r&&job===j&&mode==="playing";
    u.onboundary=e=>{if(current()&&e.name==="word"&&Number.isInteger(e.charIndex)&&e.charIndex>=0&&e.charIndex<j.parts[j.index].length-base)j.mark=Math.max(j.mark,base+e.charIndex);};
    u.onend=()=>{if(current()){j.index++;j.offset=j.mark=0;next();}};
    u.onerror=()=>{if(current())stop("Lecture interrompue. Vérifiez la synthèse vocale du téléphone.");};
    try{engine.speak(u);}catch{if(current())stop("Lecture interrompue.");}
  }
  function start(parts,voice){
    clearWait();pending=null;job={voice,parts,index:0,mark:0,offset:0};status("playing","Lecture en cours.");next();
  }
  function unavailable(parts){
    clearWait();pending=parts;status("unavailable","Aucune voix française hors connexion détectée. Vous pouvez utiliser la voix du téléphone ci-dessous.");
  }
  // Ask the browser to initialize the list before the first tap.
  voices();
  return {
    play(parts){
      stop();if(!engine||!Utterance)return status("idle","Synthèse vocale non prise en charge.");
      const cleaned=parts.filter(p=>typeof p==="string"&&p.trim()).map(p=>p.replace(/€/g," euros").replace(/%/g," pour cent").replace(/\bTTC\b/g,"toutes taxes comprises").replace(/\bHT\b/g,"hors taxes"));
      if(!cleaned.length)return status("idle","Aucun bilan à lire.");
      const list=voices(),local=select(list,true);if(local){start(cleaned,local);return;}
      if(list.length){unavailable(cleaned);return;}
      // Android browsers may populate the voice list asynchronously.
      const request=++run,deadline=Date.now()+2200;
      const check=()=>{if(request!==run||mode!=="loading")return;const available=voices(),found=select(available,true);if(found){start(cleaned,found);return;}if(Date.now()>=deadline){unavailable(cleaned);return;}clearTimeout(timer);timer=setTimeout(check,200);};
      status("loading","Recherche de la voix française…");listener=check;engine.addEventListener?.("voiceschanged",listener);check();
    },
    playSystem(){
      if(mode!=="unavailable"||!pending)return;
      // The separate, explicit user action is required before any nonlocal/default voice may receive financial text.
      const parts=pending,list=voices();start(parts,select(list,true)||select(list,false)||null);
    },
    pause(){if(mode!=="playing"||!job)return;++run;job.offset=job.mark;try{engine.cancel();}catch{}status("paused","Lecture en pause.");},
    resume(){if(mode!=="paused"||!job)return;status("playing","Lecture en cours.");next();},
    stop,get mode(){return mode;}
  };
}
let panel=null,current=null,record=null,lastAnswer=[],scopeKey="",voice=null,assistantVoice=null;
function el(tag,content,cls){const node=document.createElement(tag);if(content!=null)node.textContent=content;if(cls)node.className=cls;return node;}
function makeButton(label,action){const b=el("button",label,"secondary-btn");b.type="button";b.addEventListener("click",action);return b;}
function mount(root){
  if(panel)return panel;
  const box=el("section",null,"pgi-direction-assistant");box.id="pgi-direction-assistant";box.hidden=true;
  const headline=el("h3","Assistante de direction");box.append(headline,el("p","Interrogez les données d’Audiotel Premium Pro. Analyse statistique locale, sans consommation de crédit IA."));
  const status=el("p","Synchronisation en attente.","pgi-direction-status");status.setAttribute("role","status");
  const period=el("select");period.setAttribute("aria-label","Période de l’assistante");
  for(const [id,label] of Object.entries(labels)){const opt=el("option",label);opt.value=id;if(id==="custom")opt.disabled=true;period.append(opt);}
  period.addEventListener("change",()=>{invalidateDirection();window.dispatchEvent(new CustomEvent("pgi:command",{detail:{id:"period-"+period.value}}));});
  const form=el("form");form.className="pgi-direction-form";const input=el("input");input.type="text";input.maxLength=500;input.placeholder="Posez une question à votre assistante";input.setAttribute("aria-label","Votre question");
  const ask=el("button","Demander","secondary-btn");ask.type="submit";form.append(input,ask);
  const chat=el("div",null,"pgi-direction-chat");chat.setAttribute("aria-live","polite");
  function reply(q){
    if(!current||!q.trim())return;
    assistantVoice?.cancel();voice.stop();const response=answerDirection(q,current,record);lastAnswer=response;
    const article=el("article");article.append(el("strong","Vous"),el("p",q.slice(0,500)),el("strong","Assistante de direction"),...response.map(line=>["Activité télécom.","Finance et reversements.","Clients et portabilité.","Automatisations et supervision.","Priorités de direction."].includes(line)?el("h4",line.slice(0,-1)):el("p",line)));const speaker=makeButton("Écouter cette réponse",()=>{if(current&&article.isConnected){assistantVoice?.cancel();voice.play(response)}});speaker.classList.add("pgi-answer-speaker");article.append(speaker);chat.append(article);
    while(chat.children.length>8)chat.firstElementChild.remove();
    listenAnswer.disabled=false;assistantVoice?.setAnswer(true);input.value="";return response;
  }
  form.addEventListener("submit",e=>{e.preventDefault();reply(input.value);});
  const shortcuts=el("div",null,"pgi-direction-controls");
  for(const [l,q] of [["Activité","Activité télécom"],["Finance","Finance et reversements"],["Clients","Clients et portabilité"],["Supervision","Automatisations et supervision"],["Priorités","Priorités de direction"]])shortcuts.append(makeButton(l,()=>reply(q)));
  const clear=makeButton("Effacer la conversation",()=>{assistantVoice?.cancel();assistantVoice?.setAnswer(false);chat.replaceChildren();lastAnswer=[];listenAnswer.disabled=true;voice.stop();input.value="";});
  const voiceSection=el("section",null,"pgi-direction-voice");voiceSection.append(el("h3","Statistiques et bilan vocal"));
  const vStatus=el("p","Lecture à la demande.","pgi-direction-status");vStatus.setAttribute("role","status");
  const controls=el("div",null,"pgi-direction-controls");
  const listen=makeButton("Écouter le bilan complet",()=>{const r=buildDirectionReport(current,record);if(r){assistantVoice?.cancel();voice.play(r.all)};});
  const listenAnswer=makeButton("Écouter la réponse",()=>{if(current&&lastAnswer.length){assistantVoice?.cancel();voice.play(lastAnswer)};});listenAnswer.disabled=true;
  const pause=makeButton("Pause",()=>voice.pause()),resume=makeButton("Reprendre",()=>voice.resume()),stop=makeButton("Arrêter",()=>voice.stop());pause.disabled=resume.disabled=stop.disabled=true;
  const fallback=el("div",null,"pgi-direction-voice-fallback");fallback.hidden=true;
  const system=makeButton("Utiliser la voix française du téléphone",()=>{if(current)voice.playSystem();});
  fallback.append(el("p","La voix du téléphone peut utiliser un service de synthèse en ligne. En choisissant cette option, vous autorisez la lecture du bilan par ce service, sans crédit IA Vercel."),system);
  voice=createDirectionVoice(window.speechSynthesis,window.SpeechSynthesisUtterance,(state,msg)=>{vStatus.textContent=msg;pause.disabled=state!=="playing";resume.disabled=state!=="paused";stop.disabled=state==="idle";fallback.hidden=state!=="unavailable";assistantVoice?.update(state,msg);});
  controls.append(listen,listenAnswer,pause,resume,stop);
  const details=el("details");details.append(el("summary","Lire le bilan complet"));const transcript=el("div");details.append(transcript);
  voiceSection.append(controls,vStatus,fallback,details);
  box.append(period,status,shortcuts,form,chat,clear,voiceSection);
  root.querySelector(".pgi-exec-grid")?.after(box);
  panel={box,status,period,chat,input,transcript,listenAnswer,listen,ask};
  import("./executive-voice-input.js").then(m=>{assistantVoice=m.attachAssistantVoice(form,{canUse:()=>!!current&&!box.hidden&&!document.hidden&&(!box.closest(".view")||box.closest(".view").classList.contains("active")),question:q=>{const a=reply(q);if(a)voice.play(a)},read:()=>{if(current&&lastAnswer.length)voice.play(lastAnswer)},pause:()=>voice.pause(),resume:()=>voice.resume(),stop:()=>voice.stop(),system:()=>{if(current)voice.playSystem()}});assistantVoice.setAnswer(lastAnswer.length>0)}).catch(()=>{});
  window.addEventListener("pagehide",()=>clearDirection());
  document.addEventListener("visibilitychange",()=>{if(document.hidden){assistantVoice?.cancel();voice?.stop();}});
  const view=root.closest(".view");
  if(view&&window.MutationObserver)new window.MutationObserver(()=>{if(!view.classList.contains("active")){assistantVoice?.cancel();voice?.stop();}}).observe(view,{attributes:true,attributeFilter:["class"]});
  return panel;
}
export function invalidateDirection(){
  current=null;record=null;lastAnswer=[];scopeKey="";assistantVoice?.cancel();assistantVoice?.setAnswer(false);voice?.stop();if(panel){panel.chat.replaceChildren();panel.transcript.replaceChildren();panel.listenAnswer.disabled=true;panel.listen.disabled=true;panel.ask.disabled=true;panel.status.textContent="Actualisation des données en cours.";}
}
export function clearDirection(){
  invalidateDirection();if(panel){panel.box.hidden=true;panel.input.value="";}
}
export function renderDirectionAssistant(root,c,s){
  if(c?.assistantAuthorized!==true||c.demo){clearDirection();return;}
  const p=mount(root),k=[c.period,c.market,c.assistantScope?.from,c.assistantScope?.to].join("|");
  if(scopeKey&&k!==scopeKey)invalidateDirection();
  scopeKey=k;current=c;record=s;p.box.hidden=false;p.period.value=c.period in labels?c.period:"today";
  const report=buildDirectionReport(c,s);p.status.textContent=report.head+" "+(report.operational?"Supervision synchronisée.":"Supervision à actualiser.");
  p.ask.disabled=false;p.listen.disabled=false;
  p.transcript.replaceChildren(el("p",report.head));
  for(const [key,title] of Object.entries(report.titles)){const group=el("section",null,"pgi-direction-report-group");group.append(el("h4",title),...report.groups[key].map(line=>el("p",line)));p.transcript.append(group);}
}
