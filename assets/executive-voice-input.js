/* Private, one-question dictation. No recording/upload by the application. */
export function createQuestionDictation(Recognition,onText,onStatus,canUse=()=>true,clock={setTimeout,clearTimeout}){
 let active=null;
 const clear=(s)=>{for(const t of [s.initial,s.limit,s.silence,s.retry])clock.clearTimeout(t);};
 const text=s=>[...s.parts,s.final,s.partial].filter(Boolean).join(" ").trim().slice(0,500);
 function finish(send=true,message="Microphone arrêté."){
  const s=active;if(!s)return;active=null;clear(s);const q=send&&canUse()?text(s):"";
  try{s.r?.abort()}catch{}onStatus("idle",q?"Question reconnue. Réponse en préparation.":message);if(q)onText(q);
 }
 const stop=()=>finish(false);
 function listen(s){
  if(active!==s)return;if(!canUse()){stop();return;}
  if(++s.attempts>45){finish(true,"Aucune parole détectée. Réessayez.");return;}
  let r;try{r=new Recognition()}catch{finish(true,"Microphone non disponible.");return;}
  s.r=r;s.final=s.partial="";r.lang="fr-FR";r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
  const valid=()=>active===s&&s.r===r;
  r.onstart=()=>{if(valid())onStatus("listening","Je vous écoute… Prenez le temps de terminer votre question.");};
  r.onresult=e=>{
   if(!valid())return;if(!canUse()){stop();return;}
   const final=[],partial=[];for(let i=0;i<e.results.length;i++){const row=e.results[i],t=row[0]?.transcript?.trim();if(t)(row.isFinal?final:partial).push(t);}
   s.final=final.join(" ");s.partial=partial.join(" ");if(!text(s))return;clock.clearTimeout(s.initial);clock.clearTimeout(s.silence);
   s.silence=clock.setTimeout(()=>{if(active===s)finish(true)},5000);
   onStatus("listening","Je vous écoute… Terminez votre question ou appuyez sur Envoyer.");
  };
  r.onerror=e=>{if(!valid())return;if(e.error==="no-speech")return;
   finish(false,({"not-allowed":"Microphone bloqué. Autorisez-le dans les paramètres de ce site, puis réessayez.","service-not-allowed":"La dictée de ce navigateur est indisponible.","audio-capture":"Microphone indisponible.",network:"La reconnaissance vocale est indisponible pour le moment."})[e.error]||"Dictée interrompue.");};
  r.onend=()=>{if(!valid())return;if(!canUse()){stop();return;}
   const part=[s.final,s.partial].filter(Boolean).join(" ");if(part)s.parts.push(part);s.final=s.partial="";s.r=null;
   s.retry=clock.setTimeout(()=>listen(s),750);
  };
  try{r.start()}catch{finish(true,"Impossible de démarrer la dictée.");}
 }
 function start(){
  if(!canUse()||active)return false;if(!Recognition){onStatus("idle","Dictée non disponible dans ce navigateur. Utilisez le microphone du clavier.");return false;}
  const s={r:null,parts:[],final:"",partial:"",attempts:0};active=s;
  s.initial=clock.setTimeout(()=>{if(active===s)finish(false,"Aucune parole détectée. Réessayez.");},35000);
  s.limit=clock.setTimeout(()=>{if(active===s)finish(true,"Délai de dictée dépassé. Réessayez.");},75000);
  onStatus("listening","Activation du microphone…");listen(s);return active===s;
 }
 return {start,stop,finish:()=>finish(true,"Aucune parole reconnue."),get active(){return !!active}};
}
export function attachAssistantVoice(form,options){
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const btn=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary-btn";b.addEventListener("click",fn);return b};
 const block=el("section");block.className="pgi-assistant-vocal";
 block.append(el("h4","Mode vocal"));
 const notice=el("p","La dictée utilise le microphone et le service vocal du navigateur, qui peut fonctionner en ligne. Seule votre question est dictée. Vous pouvez parler jusqu’à 75 secondes, puis terminer et envoyer.");
 const status=el("p","Parlez ou écoutez une réponse.");status.setAttribute("role","status");
 const playback=el("p","Lecture à la demande.");playback.setAttribute("role","status");
 const controls=el("div");controls.className="pgi-assistant-vocal-controls";
 let requestEpoch=0,waiting=false;
 const cancel=()=>{requestEpoch++;if(waiting){waiting=false;status.textContent="Microphone arrêté.";speak.textContent="Parler à l’assistant";speak.disabled=!Recognition;end.disabled=true}if(dictation.active)dictation.stop()};
 async function requestMic(){
  if(waiting||dictation.active){cancel();return}if(!options.canUse()||!Recognition)return;options.stop();
  const media=window.navigator.mediaDevices;if(!media?.getUserMedia){dictation.start();return}
  const own=++requestEpoch;waiting=true;speak.textContent="Annuler la dictée";speak.disabled=false;end.disabled=true;status.textContent="Autorisez le microphone si votre téléphone le demande.";
  try{const stream=await media.getUserMedia({audio:true});stream.getTracks().forEach(t=>t.stop());if(own!==requestEpoch||!options.canUse())return;waiting=false;speak.disabled=false;end.disabled=true;dictation.start()}
  catch(e){if(own!==requestEpoch)return;waiting=false;speak.textContent="Parler à l’assistant";speak.disabled=false;end.disabled=true;status.textContent=e.name==="NotAllowedError"?"Microphone bloqué. Dans les paramètres du navigateur, autorisez le microphone pour ce site, puis réessayez.":"Microphone momentanément inaccessible. Vérifiez les autorisations du téléphone."}
 }
 const speak=btn("Parler à l’assistant",requestMic);
 const end=btn("Terminer et envoyer",()=>dictation.finish());end.disabled=true;
 const read=btn("Écouter la réponse de l’assistant",()=>{cancel();options.read()});read.disabled=true;
 const pause=btn("Pause",()=>options.pause()),resume=btn("Reprendre",()=>options.resume()),stop=btn("Arrêter la lecture",()=>options.stop());pause.disabled=resume.disabled=stop.disabled=true;
 const fallback=el("div");fallback.hidden=true;
 fallback.append(el("p","La voix du téléphone peut utiliser une synthèse en ligne. En choisissant cette option, vous autorisez la lecture de la réponse par ce service."),btn("Utiliser la voix du téléphone",()=>options.system()));
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const dictation=createQuestionDictation(Recognition,q=>{if(options.canUse())options.question(q)},(state,msg)=>{status.textContent=msg;speak.textContent=state==="listening"?"Annuler la dictée":"Parler à l’assistant";speak.disabled=!Recognition;end.disabled=state!=="listening"},options.canUse);
 if(!Recognition){notice.textContent="Pour dicter votre question, utilisez le microphone du clavier de votre téléphone.";speak.disabled=true;}
 controls.append(speak,end,read,pause,resume,stop);block.append(notice,controls,status,playback,fallback);form.after(block);
 const link=el("link");link.rel="stylesheet";link.href=new URL("./executive-voice-input.css",import.meta.url);const release=new URL(import.meta.url).search;if(release)link.href+=release;document.head.append(link);
 return {cancel,setAnswer(has){read.disabled=!has},update(state,msg){playback.textContent=msg;pause.disabled=state!=="playing";resume.disabled=state!=="paused"&&state!=="pause_pending";stop.disabled=state==="idle";fallback.hidden=state!=="unavailable"}};
}
