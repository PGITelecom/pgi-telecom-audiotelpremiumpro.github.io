/* Private hold-to-talk dictation. No recording/upload by the application. */
export function createQuestionDictation(Recognition,onText,onStatus,canUse=()=>true,clock={setTimeout,clearTimeout}){
 let active=null;
 const clear=s=>{for(const t of [s.initial,s.limit,s.retry,s.flush])clock.clearTimeout(t)};
 const text=s=>[...s.parts,s.final,s.partial].filter(Boolean).join(" ").trim().slice(0,500);
 function complete(send,message="Microphone arrêté."){
  const s=active;if(!s)return;active=null;clear(s);const q=send&&canUse()?text(s):"";
  try{s.r?.abort()}catch{}onStatus("idle",q?"Question reconnue. Réponse en préparation.":message);if(q)onText(q);
 }
 const stop=()=>complete(false);
 function park(s,message){const part=[s.final,s.partial].filter(Boolean).join(" ");if(part)s.parts.push(part);s.final=s.partial="";s.r=null;s.started=false;onStatus("waiting",message)}
 function listen(s){
  if(active!==s||s.released)return;if(!canUse()){stop();return;}
  if(++s.attempts>45){complete(false,"Dictée instable. Réessayez.");return;}
  let r;try{r=new Recognition()}catch{complete(false,"Microphone non disponible.");return;}
  s.r=r;s.started=false;s.final=s.partial="";r.lang="fr-FR";r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
  const valid=()=>active===s&&s.r===r;
  r.onstart=()=>{
   if(!valid()){try{r.abort()}catch{}return;}
   if(!canUse()||s.released){stop();return;}
   s.started=true;onStatus("listening","Je vous écoute… Maintenez le bouton, puis relâchez pour envoyer.");
  };
  r.onresult=e=>{
   if(!valid())return;if(!canUse()){stop();return;}
   const final=[],partial=[];for(let i=0;i<e.results.length;i++){const row=e.results[i],t=row[0]?.transcript?.trim();if(t)(row.isFinal?final:partial).push(t);}
   s.final=final.join(" ");s.partial=partial.join(" ");if(text(s)){s.started=true;clock.clearTimeout(s.initial);}
  };
  r.onerror=e=>{if(!valid())return;if(e.error==="no-speech"||e.error==="aborted")return;
   const message=({"not-allowed":"Microphone bloqué. Appuyez sur Activer / vérifier le microphone, puis réessayez.","service-not-allowed":"La dictée de ce navigateur est indisponible.","audio-capture":"Microphone indisponible.",network:"La reconnaissance vocale est momentanément indisponible."})[e.error]||"Dictée interrompue.";
   if(s.mode==="tap"&&!s.released&&text(s)){park(s,message+" Texte conservé. Terminez ou reprenez.");try{r.abort()}catch{}return;}
   complete(false,message);
  };
  r.onend=()=>{if(!valid())return;if(!canUse()){stop();return;}
   if(s.released){complete(true,"Aucune parole reconnue.");return;}
   if(s.mode==="tap"){
    const part=[s.final,s.partial].filter(Boolean).join(" ");if(part)s.parts.push(part);s.final=s.partial="";s.r=null;s.started=false;
    onStatus("listening",text(s)?"Question conservée. Reprise de l’écoute…":"En attente de votre voix. Reprise de l’écoute…");
    s.retry=clock.setTimeout(()=>listen(s),750);return;
   }
   const part=[s.final,s.partial].filter(Boolean).join(" ");if(part)s.parts.push(part);s.final=s.partial="";s.r=null;s.started=false;
   s.retry=clock.setTimeout(()=>listen(s),250);
  };
  try{r.start()}catch{if(s.mode==="tap"&&text(s))park(s,"Redémarrage indisponible. Texte conservé.");else complete(false,"Impossible de démarrer la dictée. Réessayez.")}
 }
 function start(mode="hold"){
  if(!canUse()||active)return false;if(!Recognition){onStatus("idle","Dictée non disponible. Utilisez le microphone du clavier.");return false;}
  const s={r:null,parts:[],final:"",partial:"",released:false,started:false,attempts:0,mode};active=s;
  s.initial=clock.setTimeout(()=>{if(active===s&&!text(s))complete(false,"Aucune parole reconnue après 35 s. Appuyez sur Parler pour réessayer.");},35000);
  s.limit=clock.setTimeout(()=>{if(active===s)complete(false,"Durée maximale atteinte (75 s). Lancez une nouvelle dictée.");},75000);
  onStatus("listening","Activation du microphone… Autorisez-le si demandé.");listen(s);return active===s;
 }
 function finish(){
  const s=active;if(!s||s.released)return;s.released=true;clear(s);
  if(!canUse()){stop();return;}
  if(!s.r){complete(true,"Aucune parole reconnue.");return;}
  if(!s.started){complete(!!text(s),"Microphone pas encore prêt. Vérifiez son autorisation, puis réessayez.");return;}
  onStatus("stopping","Finalisation de votre question…");
  s.flush=clock.setTimeout(()=>{if(active===s)complete(true,"Aucune parole reconnue.");},2000);
  try{s.r.stop()}catch{complete(true,"Aucune parole reconnue.")}
 }
 function resume(){const s=active;if(!s||s.mode!=="tap"||s.r||s.released||!canUse())return false;onStatus("listening","Activation du microphone…");listen(s);return active===s}
 return {start,stop,finish,resume,get active(){return !!active}};
}
// Captured release; cancellation never submits.
export function bindPushToTalk(button,begin,finish,cancel,help=()=>{}){
 let owner=null,touchOwner=false,touchId=null,lastTouch=0,lastPress=0;
 function clear(){owner=null;touchOwner=false;touchId=null;}
 function end(id,send){if(owner!==id)return;clear();(send?finish:cancel)();}
 function start(id,isTouch=false){if(owner!==null)return false;lastPress=Date.now();owner=id;touchOwner=isTouch;if(!begin()){clear();return false;}return true;}
 button.addEventListener("pointerdown",e=>{
  if(e.isPrimary===false||(e.pointerType!=="touch"&&e.button!==0))return;
  if(e.pointerType==="mouse"&&Date.now()-lastTouch<800)return;
  if(start(e.pointerId,e.pointerType==="touch")){try{button.setPointerCapture(e.pointerId)}catch{}}
 });
 button.addEventListener("pointerup",e=>end(e.pointerId,true));
 button.addEventListener("pointercancel",e=>end(e.pointerId,false));
 button.addEventListener("pointerleave",e=>{if(!touchOwner&&!button.hasPointerCapture?.(e.pointerId))end(e.pointerId,false)});
 button.addEventListener("lostpointercapture",e=>{if(!touchOwner||touchId===null)end(e.pointerId,false)});
 // Android WebViews and older mobile browsers can emit touch without pointer events.
 button.addEventListener("touchstart",e=>{
  lastTouch=Date.now();const t=e.changedTouches?.[0];if(!t)return;
  if(owner===null)start("touch:"+t.identifier,true);
  if(touchOwner&&touchId===null)touchId=t.identifier;
 },{passive:true});
 function touchEnd(e,send){
  lastTouch=Date.now();if(touchOwner&&Array.from(e.changedTouches||[]).some(t=>t.identifier===touchId))end(owner,send);
 }
 button.addEventListener("touchend",e=>touchEnd(e,true),{passive:true});
 button.addEventListener("touchcancel",e=>touchEnd(e,false),{passive:true});
 const key=e=>e.key===" "||e.key==="Enter";
 button.addEventListener("keydown",e=>{if(!key(e))return;e.preventDefault();if(!e.repeat)start("key:"+e.key);});
 button.addEventListener("keyup",e=>{if(key(e)){e.preventDefault();end("key:"+e.key,true)}});
 button.addEventListener("blur",()=>{if(owner!==null){clear();cancel();}});
 for(const name of ["contextmenu","dragstart"])button.addEventListener(name,e=>e.preventDefault());
 button.addEventListener("click",e=>{e.preventDefault();help(Date.now()-lastPress<800)});
 return {clear};
}
export function attachAssistantVoice(form,options){
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const btn=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary-btn";b.addEventListener("click",fn);return b};
 const block=el("section");block.className="pgi-assistant-vocal";
 block.append(el("h4","Mode vocal"));
 const notice=el("p","La dictée utilise le microphone et le service vocal du navigateur, qui peut fonctionner en ligne. Seule votre question est dictée. Appuyez sur Parler à l’assistant, autorisez le micro, puis terminez et envoyez. Vous pouvez aussi maintenir puis relâcher le bouton (75 secondes maximum).");
 const status=el("p","Parlez ou écoutez une réponse.");status.setAttribute("role","status");
 const playback=el("p","Lecture à la demande.");playback.setAttribute("role","status");
 const controls=el("div");controls.className="pgi-assistant-vocal-controls";
 const speak=el("button","Maintenez pour parler à l’assistant");speak.type="button";speak.className="secondary-btn pgi-push-to-talk";speak.setAttribute("aria-pressed","false");
 const end=btn("Annuler la dictée",()=>cancel());end.disabled=true;
 let permissionEpoch=0,authorizing=false,mode="",microReady=false,permissionTimer;const clock=options.clock||{setTimeout,clearTimeout};
 const cancel=()=>{permissionEpoch++;clock.clearTimeout(permissionTimer);if(authorizing){status.textContent="Autorisation annulée.";tap.textContent="Parler à l’assistant";}authorizing=false;hold.clear();dictation.stop();enable.disabled=false;end.disabled=true};
 const read=btn("Écouter la réponse de l’assistant",()=>{cancel();options.read()});read.disabled=true;
 const pause=btn("Pause",()=>options.pause()),resume=btn("Reprendre",()=>options.resume()),stop=btn("Arrêter la lecture",()=>options.stop());pause.disabled=resume.disabled=stop.disabled=true;
 const enable=btn("Activer / vérifier le microphone",()=>authorize(false));enable.classList.add("pgi-voice-help");
 const fallback=el("div");fallback.hidden=true;
 fallback.append(el("p","La voix du téléphone peut utiliser une synthèse en ligne. En choisissant cette option, vous autorisez la lecture de la réponse par ce service."),btn("Utiliser la voix du téléphone",()=>options.system()));
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const keyboard=()=>{cancel();status.textContent="Utilisez le microphone du clavier de votre téléphone, puis Demander.";form.querySelector?.("input")?.focus()};
 const tap=btn("Parler à l’assistant",()=>{if(authorizing){cancel();return}if(dictation.active){if(mode==="tap")dictation.finish();return}if(!Recognition){keyboard();return}if(!microReady&&window.navigator?.mediaDevices?.getUserMedia){authorize(true);return}begin("tap")});tap.classList.add("pgi-voice-help");tap.setAttribute("aria-pressed","false");
 const continueDictation=btn("Continuer à dicter",()=>{if(!dictation.resume())status.textContent="Impossible de reprendre. Terminez ou recommencez."});continueDictation.classList.add("pgi-voice-help");continueDictation.hidden=true;
 const keypad=btn("Dicter avec le clavier",keyboard);keypad.classList.add("pgi-voice-help");keypad.hidden=false;
 async function authorize(startAfter=false){
  if(!Recognition){keyboard();return}
  if(!options.canUse()){status.textContent="Le cockpit est en cours d’actualisation. Réessayez dans quelques instants.";return}
  if(authorizing)return;if(dictation.active)cancel();
  const media=window.navigator?.mediaDevices;
  if(!media?.getUserMedia){status.textContent="Autorisez le microphone dans les paramètres du navigateur, puis maintenez le bouton.";return}
  const own=++permissionEpoch;authorizing=true;enable.disabled=true;end.disabled=false;if(startAfter)tap.textContent="Annuler la demande micro";status.textContent="Autorisez le microphone dans la fenêtre du navigateur.";permissionTimer=clock.setTimeout(()=>{if(own!==permissionEpoch)return;cancel();status.textContent="Le navigateur ne répond pas. Vérifiez le microphone ou utilisez le clavier."},15000);
  try{const stream=await media.getUserMedia({audio:true});stream.getTracks().forEach(t=>t.stop());
   if(own===permissionEpoch){microReady=true;clock.clearTimeout(permissionTimer);authorizing=false;enable.disabled=false;end.disabled=true;tap.textContent="Parler à l’assistant";if(startAfter&&options.canUse()){microReady=false;if(!begin("tap"))microReady=true;return}status.textContent="Microphone prêt. Appuyez sur Parler à l’assistant pour démarrer.";}
  }catch(e){if(own===permissionEpoch){microReady=false;keypad.hidden=false;status.textContent=e.name==="NotAllowedError"?"Microphone interdit. Autorisez-le dans les paramètres de ce site et vérifiez les permissions Android.":"Microphone momentanément inaccessible. Réessayez."}}
  finally{if(own===permissionEpoch){clock.clearTimeout(permissionTimer);authorizing=false;enable.disabled=false;end.disabled=!dictation.active;if(!dictation.active)tap.textContent="Parler à l’assistant"}}
 }
 const dictation=createQuestionDictation(Recognition,q=>{if(options.canUse())options.question(q)},(state,msg)=>{
  if(state==="idle"){hold.clear();mode="";microReady=false;}
  const busy=state!=="idle",tapping=busy&&mode==="tap",stopping=state==="stopping";
  status.textContent=tapping&&msg.startsWith("Je vous écoute")?"Je vous écoute… Appuyez sur Terminer pour envoyer.":msg;
  speak.textContent=busy&&mode==="hold"?(stopping?"Finalisation…":"Relâchez pour envoyer"):"Maintenez pour parler à l’assistant";
  tap.textContent=tapping?(stopping?"Finalisation…":"Terminer et envoyer"):"Parler à l’assistant";
  speak.setAttribute("aria-pressed",String(busy&&mode==="hold"&&!stopping));tap.setAttribute("aria-pressed",String(tapping&&!stopping));
  speak.disabled=stopping||tapping;tap.disabled=stopping||(busy&&!tapping);end.disabled=!busy;enable.disabled=authorizing;
  continueDictation.hidden=state!=="waiting"||!tapping;
 },options.canUse,clock);
 function begin(kind){
  if(!Recognition){status.textContent="Dictée intégrée indisponible. Appuyez pour utiliser le clavier.";return false}
  if(!options.canUse()){status.textContent="Le cockpit est en cours d’actualisation. Réessayez dans quelques instants.";return false}
  if(authorizing){status.textContent="Autorisation du microphone en cours…";return false}
  if(dictation.active)return false;microReady=false;mode=kind;try{options.stop()}catch{}return dictation.start(kind);
 }
 const hold=bindPushToTalk(speak,()=>begin("hold"),()=>dictation.finish(),()=>dictation.stop(),recent=>{if(!Recognition)keyboard();else if(!recent&&!dictation.active)status.textContent="Maintenez le bouton, ou choisissez Parler à l’assistant (clic simple)."});
 if(!Recognition){notice.textContent="Ce navigateur ne prend pas en charge la dictée intégrée. Utilisez le microphone du clavier.";speak.textContent="Dicter avec le clavier";tap.hidden=enable.hidden=keypad.hidden=true;status.textContent="Appuyez sur Dicter avec le clavier.";}
 read.classList.add("pgi-voice-help");controls.append(tap,speak,enable,end,continueDictation,read,pause,resume,stop,keypad);block.append(notice,controls,status,playback,fallback);form.after(block);
 const link=el("link");link.rel="stylesheet";link.href=new URL("./executive-voice-input.css",import.meta.url);const release=new URL(import.meta.url).search;if(release)link.href+=release;document.head.append(link);
 return {cancel,setAnswer(has){read.disabled=!has},update(state,msg){playback.textContent=msg;pause.disabled=state!=="playing";resume.disabled=state!=="paused"&&state!=="pause_pending";stop.disabled=state==="idle";fallback.hidden=state!=="unavailable"}};
}
