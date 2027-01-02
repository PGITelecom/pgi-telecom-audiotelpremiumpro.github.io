import test from "node:test";
import assert from "node:assert/strict";
import {utcMonth,monthMetrics,permitted,identity,payoutCalendar,customerSignals,advice,csvReport,customerNextAction,exportableMetrics} from "../assets/client-professional-model.js";
import {executiveMetrics} from "../assets/executive-workspace.js";
import {publicExecutiveJournal,executiveWorkspace,trackedExecutiveJob,recordExecutiveJob,axisCoverage,summarizeExecutiveHistory} from "../backend/src/executive-workspace.mjs";
const range=utcMonth("2026-11-30T19:00:00Z");
const fixture={user:{id:"u1",permissions:["finance.read","routing.read","incidents.read"]},tenant:{id:5,default_currency:"EUR"},range:{from:range.from,to:range.to},metric_ranges:Object.fromEntries(["calls","minutes","revenue","payout"].map(k=>[k,{from:range.from,to:range.to}])),financial_by_currency:[{currency:"EUR",calls_total:100,calls_connected:75,calls_abandoned:25,billable_seconds:12000,generated_revenue_ttc:200},{currency:"USD",calls_total:20,calls_connected:10,calls_abandoned:10,billable_seconds:600,generated_revenue_ttc:100}],metric_net_payout_by_currency:[{currency:"EUR",net_payout_ht:50},{currency:"USD",net_payout_ht:20}]};
test("month report uses exact UTC period, distinct currency and complete metric ranges",()=>{
 assert.equal(range.from,"2026-11-01T00:00:00.000Z");assert.equal(range.days,30);
 const m=monthMetrics(fixture,range);assert.equal(m.calls,120);assert.equal(m.revenue,200);assert.equal(m.payout,50);assert.equal(m.minutes,210);
 assert.equal(monthMetrics({...fixture,range:{...fixture.range,from:"2026-11-02T00:00:00Z"}},range),null);
 assert.equal(monthMetrics({...fixture,metric_ranges:{...fixture.metric_ranges,payout:{from:"2026-11-02T00:00:00Z"}}},range),null);
 assert.equal(monthMetrics({...fixture,metric_net_payout_by_currency:[]},range).payout,null);
 assert.equal(identity(fixture),"5:u1");assert.notEqual(identity({...fixture,user:{id:"u2"}}),identity(fixture));
 assert.match(advice(m),/abandonnés/);
});
test("restricted financial information is excluded from summary, report and calendar",()=>{
 const restricted={...fixture,user:{id:"u1",permissions:["overview.read"]},settlements:[{status:"payable",payment_due_date:"2026-12-01",net_payout_ht:50,currency:"EUR"}]};
 const m=monthMetrics(restricted,range);assert.equal(m.finance,false);assert.equal(m.revenue,null);assert.equal(m.payout,null);assert.doesNotMatch(csvReport(m),/Montant service TTC|Net HT/);
 assert.equal(payoutCalendar(restricted),null);assert.equal(permitted(restricted,"finance.read"),false);
 assert.deepEqual(customerSignals({...restricted,operational_alerts:[{title:"hidden"}],portability_requests:[{status:"awaiting_documents"}]}),[]);
});
test("calendar only uses recorded due dates and amounts, with no paid or disputed rows",()=>{
 const m=payoutCalendar({...fixture,settlements:[{status:"paid",payment_due_date:"2026-12-01",net_payout_ht:100,currency:"EUR"},{status:"payable",payment_due_date:"2026-12-02",net_payout_ht:50,currency:"EUR"},{status:"disputed",payment_due_date:"2026-12-03",net_payout_ht:50,currency:"EUR"},{status:"payable",payment_due_date:"2026-12-03",net_payout_ht:null,currency:"EUR"}]});
 assert.deepEqual(m,[{date:"2026-12-02",currency:"EUR",net:50,status:"payable"}]);
});
test("executive journal exposes only whitelisted codes and sorts priorities",()=>{
 const row={entity_id:"2026-11-30",occurred_at:"2026-11-30T19:00:00Z",details:{schema_version:"pgi-intelligence-journal/1",status:"partial",coverage:[{source:"auto_cash",status:"waiting_external_evidence",secret:"not shared"}],tasks:[{source:"auto_cash",code:"qualified_source_required",priority:"high",reference:"private"},{source:"revenue",code:"duplicate_allocations",priority:"critical",detail:"private"},{source:"invalid html <script>",code:"bad",priority:"high"}],autonomy_observations:{private:"not shared"}}};
 const x=publicExecutiveJournal(row);assert.equal(x.tasks.length,2);assert.equal(x.tasks[0].priority,"critical");assert.doesNotMatch(JSON.stringify(x),/private|not shared|script/);assert.equal(x.external_evidence_verified,false);
});
test("missing executive evidence remains unavailable and financial totals are not fabricated",async()=>{
 const x=await executiveWorkspace({},new Date("2026-11-30T19:00:00Z"));assert.equal(x.journal,null);assert.equal(x.operations,null);assert.equal(x.bank_balance,null);assert.equal(x.execution_evidence.accounting_last_success_at,null);
 const m=executiveMetrics({fresh:true,metrics:{ca:100,margin:20,mixedCurrency:true},currency:"EUR"},x);
 assert.equal(m.find(r=>r[0]==="ca")[2],"N/D");assert.equal(m.find(r=>r[0]==="cash")[2],"N/D");
});

test("scheduled job evidence is deduplicated and never changes the original outcome",async()=>{
 const records=new Map();let calls=0;
 const store={sql:{begin:async fn=>fn({unsafe:async(q,p)=>{
  if(q.startsWith("SET LOCAL"))return [];
  if(q.includes("pg_try_advisory"))return [{acquired:true}];
  if(q.startsWith("SELECT id"))return records.has(p[0])?[{id:1}]:[];
  if(q.startsWith("INSERT")){records.set(p[0],JSON.parse(p[1]));return [{id:1}];}
  throw Error("unexpected query");
 }})}};
 const now=new Date("2026-11-30T19:00:00Z");
 assert.equal(await recordExecutiveJob(store,"accounting","success",now),true);
 assert.equal(await recordExecutiveJob(store,"accounting","success",now),true);
 assert.equal(records.size,1);
 assert.deepEqual(await trackedExecutiveJob(store,"portability",async()=>{calls++;return {ok:true,skipped:true};}),{ok:true,skipped:true});
 assert.equal(calls,1);assert.ok([...records.values()].some(r=>r.job==="portability"&&r.status==="skipped"));
 await assert.rejects(trackedExecutiveJob({}, "accounting",async()=>{throw Error("job failed");}),/job failed/);
 assert.equal(await trackedExecutiveJob({},"accounting",async()=>42),42);
});

import {engineRows,actionDescription,engineSection} from "../assets/executive-engine-view.js";
test("all fifteen internal engines have one representation and correct missing states",()=>{
 const a=axisCoverage({coverage:[{source:"auto_cash",status:"automatic_partial_review"}],tasks:[{source:"auto_cash"}]});
 const rows=engineRows(a);
 assert.equal(rows.length,15);assert.equal(new Set(rows.map(r=>r.axis)).size,15);
 assert.equal(rows.find(r=>r.axis==="cash").state,"automatic_partial_review");
 assert.equal(rows.find(r=>r.axis==="profit").signals,null);
 assert.equal(rows.find(r=>r.axis==="cash").signals,1);
 assert.equal(actionDescription({source:"auto_cash",code:"qualified_source_required"}).view,"accounting");
 assert.match(engineSection({axes:a}),/1\/15/);
});
test("history measures consecutive recorded contributions only, never causal gains",()=>{
 const row=(date,cutoff,amount)=>({entity_id:date,occurred_at:cutoff,details:{schema_version:"pgi-intelligence-journal/1",status:"partial",coverage:[{source:"auto_profit",status:"automatic_recorded_review"}],tasks:[{source:"auto_profit",code:"profit_signal_review",priority:"high"}],autonomy_observations:{economics:{basis:"recorded_call_contribution_v1",cutoff,scoped_calls:40,net_contribution_ht:amount}}}});
 const current=row("2026-11-30","2026-11-30T19:00:00Z","10.000001"),prior=row("2026-11-29","2026-11-29T19:00:00Z","5.000002");
 const r=summarizeExecutiveHistory([current,prior,prior]);
 assert.equal(r.history.length,2);assert.equal(r.outcomes.economics.delta_recorded_contribution_ht,"4.999999");assert.equal(r.outcomes.economics.causal_gain_verified,false);assert.equal(r.outcomes.recurrence.persistent,1);
 assert.equal(summarizeExecutiveHistory([current,row("2026-11-28","2026-11-28T19:00:00Z","1.000000")]).outcomes.economics,null);
});
test("customer guidance and exports respect permissions without leaking internal motors",()=>{
 const x={...fixture,user:{id:"u1",permissions:["overview.read","finance.read"]},portability_requests:[{status:"awaiting_documents"}],service_incidents:[{severity:"critical",status:"open"}]};
 const n=customerNextAction(x);assert.equal(n.anchor,"client-overview");
 const m=monthMetrics(x,range);assert.equal(m.finance,true);
 const report=exportableMetrics(m,x);assert.equal(report.finance,false);assert.doesNotMatch(csvReport(report),/Net HT|Montant service TTC/);
 assert.equal(customerNextAction({...x,user:{...x.user,email_verified:false}}).anchor,"client-activation-premium");
 assert.equal(customerNextAction({...x,user:{...x.user,permissions:["routing.read"]}}).anchor,"client-routing");
});

import {buildDirectionReport,answerDirection,createDirectionVoice} from "../assets/executive-assistant.js";
const stamp="2027-01-01T22:00:00Z",moment=Date.parse(stamp);
const director={assistantAuthorized:true,demo:false,fresh:true,period:"today",market:"FR",syncedAt:moment,assistantScope:{period:"today",market:"FR",from:"2027-01-01T00:00:00Z",to:"2027-01-01T23:59:59Z"},assistantStats:{calls_total:100,calls_connected:75,calls_abandoned:20,calls_failed:5,billable_minutes:200,asr_percent:75,currency:"EUR",currency_count:1,mixed_currency:false,generated_revenue_ttc:200,estimated_margin_ht:-10,expected_payout_ht:40,confirmed_payout_ht:20,paid_payout_ht:0}};
const source={schema_version:"pgi-executive-workspace/1",generated_at:stamp,operations:{open_ports:2,blocked_ports:1,missed_scheduled_ports:0,pending_accounts:3,pending_kyc:2,completed_ports_30d:4,mean_port_hours_30d:"12.5",due_work:0,dead_letters_30d:0,recorded_api_connections:1},journal:{recorded_at:stamp,tasks:[{priority:"high",private:"IGNORE"}]},execution_evidence:{jobs:{daily_report:{success:stamp,failed:"2026-12-31T22:00:00Z"}}}};
test("direction assistant uses verified exact aggregates, separates scope and prioritizes measured issues",()=>{
 const r=buildDirectionReport(director,source,moment);assert.equal(r.scopeOK,true);assert.match(r.groups.activite.join(" "),/100/);
 assert.match(r.groups.finance.join(" "),/200/);assert.match(r.groups.finance.join(" "),/Payés : 0/);
 assert.match(r.groups.clients.join(" "),/Tous marchés/);
 assert.match(r.groups.priorites.join(" "),/20 % des appels/);
 assert.match(r.groups.priorites.join(" "),/contribution négative/);
 assert.match(r.groups.priorites.join(" "),/portabilités bloquées/);
 assert.doesNotMatch(r.all.join(" "),/IGNORE/);
 assert.match(r.groups.supervision.join(" "),/Dernier résultat : réussite/);
 assert.doesNotMatch(answerDirection("Priorités de direction",director,source,moment).join(" "),/Montant des services TTC/);
 assert.match(answerDirection("Quel est le chiffre d'affaires ?",director,source,moment).join(" "),/200/);
 assert.match(answerDirection("combien de clients aujourd’hui",director,source,moment).join(" "),/nouveaux clients.*ne sont pas mesurés/);
 assert.match(answerDirection("chiffre hier",director,source,moment).join(" "),/Choisissez/);
 assert.match(answerDirection("statut Stripe",director,source,moment).join(" "),/ne figure pas/);
});
test("direction assistant refuses other roles, demo, stale data and mixed currencies",()=>{
 assert.equal(buildDirectionReport({...director,assistantAuthorized:false},source,moment),null);
 assert.equal(buildDirectionReport({...director,demo:true},source,moment),null);
 const stale=buildDirectionReport(director,source,moment+151000);assert.equal(stale.scopeOK,false);assert.equal(stale.operational,false);assert.doesNotMatch(stale.groups.finance.join(" "),/200/);
 const wrong=buildDirectionReport({...director,market:"DE"},source,moment);assert.equal(wrong.scopeOK,false);
 const mixed=buildDirectionReport({...director,assistantStats:{...director.assistantStats,mixed_currency:true}},source,moment);assert.doesNotMatch(mixed.groups.finance.join(" "),/200/);
 const missing=buildDirectionReport({...director,assistantStats:{}},null,moment);assert.match(missing.groups.activite.join(" "),/non disponible/);assert.doesNotMatch(missing.groups.activite.join(" "),/Appels enregistrés : 0/);
});
test("native French voice resumes the identical utterance without cancellation",()=>{
 const utterances=[],statuses=[];let cancels=0,pauses=0,resumes=0;class U{constructor(t){this.text=t;}}
 const engine={paused:false,speaking:false,pending:false,getVoices:()=>[{lang:"fr-FR",localService:false},{lang:"fr-FR",localService:true}],speak(u){utterances.push(u);this.speaking=true;u.onstart?.()},cancel(){cancels++;this.speaking=false},pause(){pauses++;this.paused=true},resume(){resumes++;this.paused=false}};
 const voice=createDirectionVoice(engine,U,(state,msg)=>statuses.push([state,msg]),{android:false});voice.play(["Un bilan en euros.","Deuxième partie."]);
 assert.equal(voice.mode,"playing");assert.equal(utterances[0].voice.localService,true);assert.equal(utterances[0].rate,.85);
 utterances[0].onboundary({name:"word",charIndex:3});voice.pause();assert.equal(voice.mode,"paused");assert.equal(cancels,0);assert.equal(pauses,1);
 voice.resume();assert.equal(resumes,1);assert.equal(utterances.length,1);assert.equal(voice.mode,"playing");utterances[0].onend();assert.equal(utterances[1].text,"Deuxième partie.");voice.stop();utterances[1].onend();assert.equal(voice.mode,"idle");assert.equal(cancels,1);
 const noLocal=createDirectionVoice({...engine,getVoices:()=>[{lang:"fr-FR",localService:false}]},U);noLocal.play(["Privé"]);assert.equal(noLocal.mode,"unavailable");assert.equal(utterances.length,2);noLocal.playSystem();assert.equal(utterances.length,3);assert.equal(utterances[2].voice.localService,false);noLocal.stop();
});
test("Android pauses at the end of the current short group and resumes the exact next group",async()=>{
 const {speechGroups}=await import("../assets/executive-direction-voice.js");
 const inputs=["Voici le bilan complet de votre activité téléphonique, avec 1 250,00 euros de revenus enregistrés ce mois.","Passons aux clients et à leurs dossiers en attente."];
 const groups=speechGroups(inputs);assert.equal(groups.join(" "),inputs.join(" "));assert.ok(groups.length>=4);assert.ok(groups.some(x=>x.includes("1 250,00 euros")));
 let cancel=0,nativePause=0,nativeResume=0;const spoken=[];class U{constructor(t){this.text=t}}
 const e={getVoices:()=>[{lang:"fr-FR",localService:true}],speak:u=>spoken.push(u),cancel:()=>cancel++,pause:()=>nativePause++,resume:()=>nativeResume++};
 const voice=createDirectionVoice(e,U,()=>{},{android:true});voice.play(inputs);assert.equal(spoken[0].text,groups[0]);voice.pause();assert.equal(voice.mode,"pause_pending");assert.equal(cancel,0);assert.equal(nativePause,0);
 spoken[0].onend();assert.equal(voice.mode,"paused");assert.equal(spoken.length,1);voice.resume();assert.equal(spoken[1].text,groups[1]);assert.equal(nativeResume,0);
 voice.pause();voice.resume();assert.equal(voice.mode,"playing");assert.equal(spoken.length,2);spoken[1].onend();assert.equal(spoken[2].text,groups[2]);
 for(let i=2;i<groups.length;i++)spoken[i].onend();assert.equal(voice.mode,"idle");assert.deepEqual(spoken.map(x=>x.text),groups);assert.equal(cancel,0);
 voice.play(inputs);const old=spoken.at(-1);voice.pause();voice.stop();old.onend();assert.equal(voice.mode,"idle");assert.equal(cancel,1);
});
test("unexpected native pause cancellation resumes from the last word boundary without replaying prior text",()=>{
 const spoken=[];class U{constructor(t){this.text=t}};const e={getVoices:()=>[{lang:"fr-FR",localService:true}],speak(u){spoken.push(u);u.onstart?.()},cancel(){},pause(){spoken.at(-1).onend()},resume(){}};
 const voice=createDirectionVoice(e,U,()=>{},{android:false});voice.play(["Un bilan en euros.","Deuxième partie."]);spoken[0].onboundary({name:"word",charIndex:3});voice.pause();assert.equal(voice.mode,"paused");voice.resume();assert.equal(spoken[1].text,"bilan en euros.");spoken[1].onend();assert.equal(spoken[2].text,"Deuxième partie.");voice.stop();
});

test("delayed Android voice inventory is awaited and a cancelled request cannot send private text",()=>{
 let inventory=[],changed=null;const spoken=[];class U{constructor(t){this.text=t;}}
 const engine={getVoices:()=>inventory,speak:u=>spoken.push(u),cancel(){},addEventListener:(name,fn)=>{changed=fn;},removeEventListener:(name,fn)=>{if(changed===fn)changed=null;}};
 const voice=createDirectionVoice(engine,U);voice.play(["Données privées"]);
 assert.equal(voice.mode,"loading");assert.equal(spoken.length,0);
 inventory=[{lang:"fr_FR",localService:true}];changed();assert.equal(voice.mode,"playing");assert.equal(spoken[0].lang,"fr-FR");voice.stop();
 inventory=[];voice.play(["Ne doit pas être lu"]);const late=changed;voice.stop();inventory=[{lang:"fr-FR",localService:true}];late();assert.equal(spoken.length,1);assert.equal(changed,null);
 const remote=createDirectionVoice({...engine,getVoices:()=>[{lang:"en-US",localService:true},{lang:"fr-FR",localService:false}]},U);remote.play(["Privé"]);assert.equal(remote.mode,"unavailable");remote.stop();remote.playSystem();assert.equal(spoken.length,1);
});

test("hold-to-talk waits through pauses and premature ends, sends only after release and preserves final speech",async()=>{
 const {createQuestionDictation}=await import("../assets/executive-voice-input.js");
 let latest,starts=0,aborts=0,stops=0,allowed=true,autoStart=true,now=0,id=0;const texts=[],states=[],timers=new Map();
 const clock={setTimeout(fn,ms){timers.set(++id,{fn,at:now+ms});return id},clearTimeout(i){timers.delete(i)}};
 function advance(ms){const end=now+ms;while(true){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=next[1].at;next[1].fn();}now=end;}
 class Recognition{constructor(){latest=this;}start(){starts++;if(autoStart)this.onstart?.()}stop(){stops++}abort(){aborts++;this.onend?.()}}
 const row=(text,isFinal=true)=>Object.assign([{transcript:text}],{isFinal});
 const voice=createQuestionDictation(Recognition,q=>texts.push(q),(state,msg)=>states.push([state,msg]),()=>allowed,clock);
 assert.equal(voice.start(),true);assert.equal(latest.lang,"fr-FR");assert.equal(latest.continuous,true);assert.equal(latest.interimResults,true);assert.equal(voice.start(),false);
 const first=latest;advance(12000);first.onerror({error:"no-speech"});first.onend();advance(250);assert.equal(starts,2);assert.equal(voice.active,true);assert.deepEqual(texts,[]);
 latest.onresult({results:[row("Combien d’appels")]});advance(7000);assert.equal(texts.length,0);assert.equal(voice.active,true);
 latest.onend();advance(250);assert.equal(starts,3);
 latest.onresult({results:[row("avons-nous reçus",false)]});const last=latest;voice.finish();voice.finish();assert.equal(stops,1);assert.deepEqual(texts,[]);
 last.onresult({results:[row("avons-nous reçus aujourd’hui ?")]});last.onend();last.onend();advance(10000);assert.deepEqual(texts,["Combien d’appels avons-nous reçus aujourd’hui ?"]);assert.equal(starts,3);
 voice.start();latest.onresult({results:[row("Combien de clients ?")]});latest.onend();voice.finish();advance(1000);assert.equal(starts,4);assert.deepEqual(texts,["Combien d’appels avons-nous reçus aujourd’hui ?","Combien de clients ?"]);
 voice.start();latest.onresult({results:[row("Délai",false)]});voice.finish();advance(2000);assert.equal(texts.at(-1),"Délai");assert.equal(voice.active,false);
 voice.start();latest.onresult({results:[row("Privé")]});voice.finish();const cancelled=latest;voice.stop();cancelled.onend();advance(10000);assert.equal(texts.length,3);
 autoStart=false;voice.start();const pending=latest;voice.finish();pending.onstart();pending.onresult({results:[row("Ne pas transmettre")]});pending.onend();assert.equal(voice.active,false);assert.equal(texts.length,3);
 autoStart=true;voice.start();advance(75000);assert.equal(voice.active,false);assert.equal(texts.length,3);
 voice.start();latest.onerror({error:"not-allowed"});assert.match(states.at(-1)[1],/Microphone bloqué/);assert.equal(voice.active,false);
 voice.start();allowed=false;latest.onresult({results:[row("Ne pas transmettre")]});advance(10000);assert.equal(voice.active,false);assert.equal(texts.length,3);assert.equal(voice.start(),false);assert.ok(aborts>=8);
});

test("actual assistant microphone button handles Android pointer hold, release, cancellation and keypad without click toggles",async()=>{
 const {attachAssistantVoice}=await import("../assets/executive-voice-input.js");
 const oldDocument=globalThis.document,oldWindow=globalThis.window;
 class Node extends EventTarget {
  constructor(tag){super();this.tag=tag;this.children=[];this.attributes={};this.classList={add:()=>{}};}
  append(...nodes){this.children.push(...nodes)}
  after(node){this.sibling=node}
  setAttribute(name,value){this.attributes[name]=value}
  setPointerCapture(id){this.capture=id}
  hasPointerCapture(id){return this.capture===id}
  event(name,props={}){if(this.disabled&&name==="click")return;const e=new Event(name,{cancelable:true});Object.assign(e,{button:0,isPrimary:true,...props});const previous=activation;activation=name==="click";this.dispatchEvent(e);activation=previous;}
 }
 const form=new Node("form"),head=new Node("head"),texts=[],playback=[];let latest,starts=0,asyncStart=false,allowed=true,permissionResolve,permissionReject,permissionStopped=0,focus=0,activation=false,strictActivation=false,now=0,id=0;
 const timers=new Map();const clock={setTimeout(fn,ms){timers.set(++id,{fn,at:now+ms});return id},clearTimeout(i){timers.delete(i)}};
 function advance(ms){const end=now+ms;while(true){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=next[1].at;next[1].fn();}now=end;}
 form.querySelector=()=>({focus:()=>focus++});
 class Recognition{constructor(){latest=this}start(){if(strictActivation&&!activation)throw Error("User activation required");starts++;if(!asyncStart)this.onstart?.()}stop(){this.onresult?.({results:[Object.assign([{transcript:"Question finale"}],{isFinal:true})]});this.onend?.()}abort(){this.onend?.()}}
 globalThis.document={createElement:tag=>new Node(tag),head};globalThis.window={webkitSpeechRecognition:Recognition,navigator:{mediaDevices:{getUserMedia:()=>new Promise((resolve,reject)=>{permissionResolve=resolve;permissionReject=reject})}}};
 try{
  const assistant=attachAssistantVoice(form,{clock,canUse:()=>allowed,question:q=>texts.push(q),stop:()=>playback.push("stop"),read:()=>playback.push("read"),pause:()=>playback.push("pause"),resume:()=>playback.push("resume"),system:()=>playback.push("system")});
  const controls=form.sibling.children.find(n=>n.className==="pgi-assistant-vocal-controls"),[tap,speak,status,enable,cancel,continueDictation,read,pause,resume]=controls.children;
  assert.equal(status.className,"pgi-mic-status");assert.equal(status.attributes["aria-live"],"polite");assert.match(status.textContent,/API de dictée détectée/);
  assert.match(speak.textContent,/Maintenez pour parler/);speak.event("pointerdown",{pointerId:5,pointerType:"touch"});speak.event("touchstart",{changedTouches:[{identifier:1}]});assert.equal(speak.attributes["aria-pressed"],"true");assert.equal(starts,1);assert.deepEqual(texts,[]);
  speak.event("pointerleave",{pointerId:5});assert.equal(starts,1);speak.event("touchend",{changedTouches:[{identifier:1}]});speak.event("pointerup",{pointerId:5});speak.event("lostpointercapture",{pointerId:5});speak.event("click");assert.deepEqual(texts,["Question finale"]);assert.equal(speak.attributes["aria-pressed"],"false");
  speak.event("pointerdown",{pointerId:6});speak.event("pointercancel",{pointerId:6});speak.event("pointerup",{pointerId:6});assert.equal(texts.length,1);
  speak.event("keydown",{key:" "});speak.event("keydown",{key:" ",repeat:true});speak.event("keyup",{key:" "});assert.equal(texts.length,2);
  speak.event("keydown",{key:"Enter"});speak.event("blur");speak.event("keyup",{key:"Enter"});assert.equal(texts.length,2);
  speak.event("pointerdown",{pointerId:7});cancel.event("click");speak.event("pointerup",{pointerId:7});assert.equal(texts.length,2);
  asyncStart=true;speak.event("pointerdown",{pointerId:8});const pending=latest;speak.event("pointerup",{pointerId:8});pending.onstart();assert.equal(texts.length,2);
  asyncStart=false;speak.event("pointerdown",{pointerId:9});assistant.cancel();speak.event("pointerup",{pointerId:9});assert.equal(texts.length,2);
  speak.event("touchstart",{changedTouches:[{identifier:2}]});assert.equal(speak.attributes["aria-pressed"],"true");speak.event("touchend",{changedTouches:[{identifier:2}]});assert.equal(texts.length,3);
  speak.event("touchstart",{changedTouches:[{identifier:3}]});speak.event("touchcancel",{changedTouches:[{identifier:3}]});speak.event("touchend",{changedTouches:[{identifier:3}]});assert.equal(texts.length,3);
  allowed=false;speak.event("touchstart",{changedTouches:[{identifier:4}]});assert.match(status.textContent,/actualisation/);speak.event("touchend",{changedTouches:[{identifier:4}]});assert.equal(texts.length,3);allowed=true;
  enable.event("click");assert.match(status.textContent,/Bouton reçu/);assert.match(enable.textContent,/Vérification du microphone/);assert.equal(status.attributes["data-state"],"pending");speak.event("touchstart",{changedTouches:[{identifier:5}]});assert.match(status.textContent,/Autorisation/);speak.event("touchend",{changedTouches:[{identifier:5}]});permissionResolve({getTracks:()=>[{stop:()=>permissionStopped++}]});await Promise.resolve();assert.equal(permissionStopped,1);assert.match(status.textContent,/Microphone accessible/);assert.match(enable.textContent,/Micro accessible/);assert.equal(status.attributes["data-state"],"ready");assert.equal(texts.length,3);
  enable.event("click");permissionReject({name:"NotAllowedError"});await Promise.resolve();assert.match(status.textContent,/Autorisation refusée/);assert.match(status.textContent,/Android/);assert.match(enable.textContent,/Micro refusé/);assert.equal(status.attributes["data-state"],"error");
  enable.event("click");const latePermission=permissionResolve;advance(15000);assert.match(status.textContent,/Pas de réponse du navigateur après 15 s/);assert.equal(enable.disabled,false);assert.match(enable.textContent,/Réessayer/);latePermission({getTracks:()=>[{stop:()=>permissionStopped++}]});await Promise.resolve();assert.equal(permissionStopped,2);assert.match(status.textContent,/Pas de réponse/);
  enable.event("click");cancel.event("click");permissionResolve({getTracks:()=>[{stop:()=>permissionStopped++}]});await Promise.resolve();assert.equal(permissionStopped,3);assert.match(status.textContent,/annulée/);
  // A mobile engine requiring transient activation rejects down-events but accepts the trusted click path synchronously.
  strictActivation=true;const beforeTap=starts;speak.event("pointerdown",{pointerId:10,pointerType:"touch"});speak.event("touchstart",{changedTouches:[{identifier:10}]});speak.event("touchend",{changedTouches:[{identifier:10}]});assert.equal(starts,beforeTap);assert.match(status.textContent,/Impossible/);
  tap.event("click");assert.equal(starts,beforeTap+1);assert.match(tap.textContent,/Terminer/);assert.equal(speak.disabled,true);assert.match(status.textContent,/Je vous écoute/);assert.equal(texts.length,3);
  latest.onresult({results:[Object.assign([{transcript:"Premier fragment"}],{isFinal:true})]});const parked=latest;parked.onend();assert.equal(continueDictation.hidden,false);assert.equal(texts.length,3);assert.match(status.textContent,/pause/);
  continueDictation.event("click");assert.equal(starts,beforeTap+2);assert.equal(continueDictation.hidden,true);assert.equal(texts.length,3);tap.event("click");parked.onend();assert.equal(texts.length,4);assert.equal(texts.at(-1),"Premier fragment Question finale");assert.match(tap.textContent,/Parler/);
  tap.event("click");cancel.event("click");assert.equal(texts.length,4);assert.equal(speak.disabled,false);
   asyncStart=true;tap.event("click");assert.match(status.textContent,/Bouton reçu/);advance(10000);assert.match(status.textContent,/Aucun démarrage vocal confirmé/);assert.equal(status.attributes["data-state"],"error");assert.match(tap.textContent,/Parler/);assert.equal(enable.disabled,false);assert.equal(texts.length,4);
   tap.event("click");assert.equal(enable.disabled,false);enable.event("click");assert.match(status.textContent,/Bouton reçu/);permissionResolve({getTracks:()=>[{stop:()=>permissionStopped++}]});await Promise.resolve();assert.equal(permissionStopped,4);assert.match(status.textContent,/Microphone accessible/);assert.match(tap.textContent,/Parler/);assert.equal(texts.length,4);
   tap.event("click");controls.children.at(-1).event("click");assert.equal(focus,1);assert.equal(enable.disabled,false);assert.match(tap.textContent,/Parler/);assert.equal(texts.length,4);asyncStart=false;
  assistant.setAnswer(true);read.event("click");assistant.update("playing","Lecture");pause.event("click");assistant.update("paused","Pause");resume.event("click");assert.deepEqual(playback.slice(-3),["read","pause","resume"]);
  globalThis.window={};const f2=new Node("form");f2.querySelector=()=>({focus:()=>focus++});attachAssistantVoice(f2,{canUse:()=>true,question:q=>texts.push(q),stop(){},read(){},pause(){},resume(){},system(){}});const kb=f2.sibling.children.find(n=>n.className==="pgi-assistant-vocal-controls").children[1];assert.match(kb.textContent,/clavier/);assert.notEqual(kb.disabled,true);kb.event("click");assert.equal(focus,2);assert.equal(texts.length,4);
 }finally{globalThis.document=oldDocument;globalThis.window=oldWindow;}
});

test("targeted director answers one question at a time using actual account counts and no invented acquisition data",async()=>{
 const data={...source,operations:{...source.operations,total_accounts:9,active_accounts:2,new_accounts_today:1,new_accounts_yesterday:3,new_accounts_month:6}};
 const answer=q=>answerDirection(q,director,data,moment).join(" ");
 for(const [q,expected] of [
  ["Combien d’appels ai-je reçus aujourd’hui ?",/Appels enregistrés.*100/],
  ["Combien d’appels ont abouti ?",/Appels aboutis.*75/],
  ["Combien de clients aujourd’hui ?",/Nouveaux comptes clients créés aujourd’hui : 1/],
  ["Et combien de nouveaux comptes hier ?",/créés hier : 3/],
  ["Combien de clients au total ?",/total : 9/],
  ["Combien de clients actifs ?",/actif : 2/],
  ["Quelle marge ai-je dégagée ?",/Contribution télécom HT.*10/],
  ["Quel est le reversement payé ?",/payés.*0/],
  ["Combien de portabilités bloquées ?",/bloquées : 1/],
  ["Combien de visiteurs ?",/fréquentation/],
  ["Comment tu t’appelles ?",/assistant de direction/],
  ["Est-ce que tu m’entends ?",/question m’est bien parvenue/]
 ]){const result=answer(q);assert.match(result,expected,q);assert.doesNotMatch(result,/Je peux analyser l’activité télécom/);}
 assert.doesNotMatch(answer("Combien d’appels ?"),/Reversements|Portabilités|Finance/);
 const {questionRange,fetchQuestionPeriod}=await import("../assets/executive-question-period.js");
 assert.deepEqual(questionRange("Combien hier ?",Date.parse("2027-01-02T00:05:00Z")),{period:"yesterday",from:"2026-12-31T23:00:00.000Z",to:"2027-01-01T22:59:59.999Z"});
 let requested;const actual=await fetchQuestionPeriod("Combien d’appels hier ?",director,data,answerDirection,{summary:(from,to,market)=>{requested={from,to,market};return Promise.resolve({...director.assistantStats,calls_total:44})}},Date.parse("2027-01-02T00:05:00Z"));assert.match(actual.join(" "),/hier.*44/);assert.equal(requested.market,"FR");
});
