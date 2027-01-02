/* Private hold-to-talk dictation. No recording/upload by the application. */
export function createQuestionDictation(Recognition,onText,onStatus,canUse=()=>true,clock={setTimeout,clearTimeout}){
 let active=null;
 const clear=s=>{for(const t of [s.limit,s.retry,s.flush])clock.clearTimeout(t)};
 const text=s=>[...s.parts,s.final,s.partial].filter(Boolean).join(" ").trim().slice(0,500);
 function complete(send,message="Microphone arrêté."){
  const s=active;if(!s)return;active=null;clear(s);const q=send&&canUse()?text(s):"";
  try{s.r?.abort()}catch{}onStatus("idle",q?"Question reconnue. Réponse en préparation.":message);if(q)onText(q);
 }
 const stop=()=>complete(false);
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
   s.final=final.join(" ");s.partial=partial.join(" ");
  };
  r.onerror=e=>{if(!valid())return;if(e.error==="no-speech"||e.error==="aborted")return;
   complete(false,({"not-allowed":"Microphone bloqué. Autorisez-le dans les paramètres de ce site, puis réessayez.","service-not-allowed":"La dictée de ce navigateur est indisponible.","audio-capture":"Microphone indisponible.",network:"La reconnaissance vocale est momentanément indisponible."})[e.error]||"Dictée interrompue.");
  };
  r.onend=()=>{if(!valid())return;if(!canUse()){stop();return;}
   if(s.released){complete(true,"Aucune parole reconnue.");return;}
   const part=[s.final,s.partial].filter(Boolean).join(" ");if(part)s.parts.push(part);s.final=s.partial="";s.r=null;s.started=false;
   s.retry=clock.setTimeout(()=>listen(s),250);
  };
  try{r.start()}catch{complete(false,"Impossible de démarrer la dictée. Réessayez.")}
 }
 function start(){
  if(!canUse()||active)return false;if(!Recognition){onStatus("idle","Dictée non disponible. Utilisez le microphone du clavier.");return false;}
  const s={r:null,parts:[],final:"",partial:"",released:false,started:false,attempts:0};active=s;
  s.limit=clock.setTimeout(()=>{if(active===s)complete(false,"Durée maximale atteinte (75 s). Maintenez de nouveau pour poser votre question.");},75000);
  onStatus("listening","Activation du microphone… Autorisez-le si demandé.");listen(s);return active===s;
 }
 function finish(){
  const s=active;if(!s||s.released)return;s.released=true;clear(s);
  if(!canUse()){stop();return;}
  if(!s.r){complete(true,"Aucune parole reconnue.");return;}
  if(!s.started){complete(!!text(s),"Microphone pas encore prêt. Maintenez de nouveau pour parler.");return;}
  onStatus("stopping","Finalisation de votre question…");
  s.flush=clock.setTimeout(()=>{if(active===s)complete(true,"Aucune parole reconnue.");},2000);
  try{s.r.stop()}catch{complete(true,"Aucune parole reconnue.")}
 }
 return {start,stop,finish,get active(){return !!active}};
}
// Captured release; cancellation never submits.
export function bindPushToTalk(button,begin,finish,cancel){
 let owner=null;
 function clear(){owner=null;}
 function end(id,send){if(owner!==id)return;clear();(send?finish:cancel)();}
 function start(id){if(owner!==null)return false;owner=id;if(!begin()){clear();return false;}return true;}
 button.addEventListener("pointerdown",e=>{
  if(e.button!==0||e.isPrimary===false)return;e.preventDefault();
  if(start(e.pointerId)){try{button.setPointerCapture(e.pointerId)}catch{}}
 });
 button.addEventListener("pointerup",e=>end(e.pointerId,true));
 button.addEventListener("pointercancel",e=>end(e.pointerId,false));
 button.addEventListener("pointerleave",e=>{if(!button.hasPointerCapture?.(e.pointerId))end(e.pointerId,false)});
 button.addEventListener("lostpointercapture",e=>end(e.pointerId,false));
 const key=e=>e.key===" "||e.key==="Enter";
 button.addEventListener("keydown",e=>{if(!key(e))return;e.preventDefault();if(!e.repeat)start("key:"+e.key);});
 button.addEventListener("keyup",e=>{if(key(e)){e.preventDefault();end("key:"+e.key,true)}});
 button.addEventListener("blur",()=>{if(owner!==null){clear();cancel();}});
 for(const name of ["contextmenu","dragstart","click"])button.addEventListener(name,e=>e.preventDefault());
 return {clear};
}
export function attachAssistantVoice(form,options){
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const btn=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary-btn";b.addEventListener("click",fn);return b};
 const block=el("section");block.className="pgi-assistant-vocal";
 block.append(el("h4","Mode vocal"));
 const notice=el("p","La dictée utilise le microphone et le service vocal du navigateur, qui peut fonctionner en ligne. Seule votre question est dictée. Maintenez le bouton pour parler (75 secondes maximum). Relâchez pour envoyer la question.");
 const status=el("p","Parlez ou écoutez une réponse.");status.setAttribute("role","status");
 const playback=el("p","Lecture à la demande.");playback.setAttribute("role","status");
 const controls=el("div");controls.className="pgi-assistant-vocal-controls";
 const speak=el("button","Maintenez pour parler à l’assistant");speak.type="button";speak.className="secondary-btn pgi-push-to-talk";speak.setAttribute("aria-pressed","false");
 const end=btn("Annuler la dictée",()=>cancel());end.disabled=true;
 const cancel=()=>{hold.clear();dictation.stop()};
 const read=btn("Écouter la réponse de l’assistant",()=>{cancel();options.read()});read.disabled=true;
 const pause=btn("Pause",()=>options.pause()),resume=btn("Reprendre",()=>options.resume()),stop=btn("Arrêter la lecture",()=>options.stop());pause.disabled=resume.disabled=stop.disabled=true;
 const fallback=el("div");fallback.hidden=true;
 fallback.append(el("p","La voix du téléphone peut utiliser une synthèse en ligne. En choisissant cette option, vous autorisez la lecture de la réponse par ce service."),btn("Utiliser la voix du téléphone",()=>options.system()));
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const dictation=createQuestionDictation(Recognition,q=>{if(options.canUse())options.question(q)},(state,msg)=>{
  status.textContent=msg;speak.textContent=state==="listening"?"Relâchez pour envoyer":state==="stopping"?"Finalisation…":"Maintenez pour parler à l’assistant";
  speak.setAttribute("aria-pressed",String(state==="listening"));speak.disabled=!Recognition||state==="stopping";end.disabled=state==="idle";
  if(state==="idle")hold.clear();
 },options.canUse);
 const hold=bindPushToTalk(speak,()=>{if(!options.canUse()||!Recognition||dictation.active)return false;options.stop();return dictation.start()},()=>dictation.finish(),()=>dictation.stop());
 if(!Recognition){notice.textContent="Pour dicter votre question, utilisez le microphone du clavier de votre téléphone.";speak.disabled=true;}
 controls.append(speak,end,read,pause,resume,stop);block.append(notice,controls,status,playback,fallback);form.after(block);
 const link=el("link");link.rel="stylesheet";link.href=new URL("./executive-voice-input.css",import.meta.url);const release=new URL(import.meta.url).search;if(release)link.href+=release;document.head.append(link);
 return {cancel,setAnswer(has){read.disabled=!has},update(state,msg){playback.textContent=msg;pause.disabled=state!=="playing";resume.disabled=state!=="paused"&&state!=="pause_pending";stop.disabled=state==="idle";fallback.hidden=state!=="unavailable"}};
}
