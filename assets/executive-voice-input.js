/* Private, one-question dictation. No recording/upload by the application. */
export function createQuestionDictation(Recognition,onText,onStatus,canUse=()=>true){
 let active=null,timer=null,epoch=0;
 const stop=()=>{++epoch;clearTimeout(timer);const r=active;active=null;try{r?.abort()}catch{}onStatus("idle","Microphone arrêté.");};
 function start(){
  if(!canUse()||active)return false;
  if(!Recognition){onStatus("idle","Dictée non disponible dans ce navigateur. Utilisez le microphone du clavier.");return false;}
  let r;try{r=new Recognition()}catch{onStatus("idle","Microphone non disponible.");return false;}
  const token=++epoch;active=r;r.lang="fr-FR";r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
  const valid=()=>active===r&&token===epoch;
  const done=(msg)=>{if(!valid())return;clearTimeout(timer);active=null;++epoch;onStatus("idle",msg);};
  r.onstart=()=>{if(valid())onStatus("listening","Je vous écoute…");};
  r.onresult=e=>{
   if(!valid()||!canUse())return;
   const parts=[];for(let i=e.resultIndex||0;i<e.results.length;i++){const row=e.results[i];if(row.isFinal&&row[0]?.transcript)parts.push(row[0].transcript);}
   const question=parts.join(" ").trim().slice(0,500);if(!question)return;
   done("Question reconnue. Réponse en préparation.");try{r.stop()}catch{}onText(question);
  };
  r.onerror=e=>done(({ "not-allowed":"Microphone bloqué. Autorisez-le dans les paramètres de ce site, puis réessayez.", "service-not-allowed":"La dictée de ce navigateur est indisponible.", "no-speech":"Aucune parole détectée. Réessayez.", "audio-capture":"Microphone indisponible.",network:"La reconnaissance vocale est indisponible pour le moment."})[e.error]||"Dictée interrompue.");
  r.onend=()=>done("Dictée terminée.");
  try{onStatus("listening","Activation du microphone…");r.start();timer=setTimeout(()=>{if(valid()){stop();onStatus("idle","Délai de dictée dépassé. Réessayez.");}},18000);return true;}catch{done("Impossible de démarrer la dictée.");return false;}
 }
 return {start,stop,get active(){return !!active}};
}
export function attachAssistantVoice(form,options){
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const btn=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary-btn";b.addEventListener("click",fn);return b};
 const block=el("section");block.className="pgi-assistant-vocal";
 block.append(el("h4","Mode vocal"));
 const notice=el("p","La dictée utilise le microphone et le service vocal du navigateur, qui peut fonctionner en ligne. Seule votre question est dictée.");
 const status=el("p","Parlez ou écoutez une réponse.");status.setAttribute("role","status");
 const playback=el("p","Lecture à la demande.");playback.setAttribute("role","status");
 const controls=el("div");controls.className="pgi-assistant-vocal-controls";
 let requestEpoch=0,waiting=false;
 const cancel=()=>{requestEpoch++;if(waiting){waiting=false;status.textContent="Microphone arrêté.";speak.disabled=!Recognition;end.disabled=true}if(dictation.active)dictation.stop()};
 async function requestMic(){
  if(!options.canUse()||waiting||dictation.active||!Recognition)return;options.stop();
  const media=window.navigator.mediaDevices;if(!media?.getUserMedia){dictation.start();return}
  const own=++requestEpoch;waiting=true;speak.disabled=true;end.disabled=false;status.textContent="Autorisez le microphone si votre téléphone le demande.";
  try{const stream=await media.getUserMedia({audio:true});stream.getTracks().forEach(t=>t.stop());if(own!==requestEpoch||!options.canUse())return;waiting=false;speak.disabled=false;end.disabled=true;dictation.start()}
  catch(e){if(own!==requestEpoch)return;waiting=false;speak.disabled=false;end.disabled=true;status.textContent=e.name==="NotAllowedError"?"Microphone bloqué. Dans les paramètres du navigateur, autorisez le microphone pour ce site, puis réessayez.":"Microphone momentanément inaccessible. Vérifiez les autorisations du téléphone."}
 }
 const speak=btn("Parler à l’assistante",requestMic);
 const end=btn("Arrêter la dictée",cancel);end.disabled=true;
 const read=btn("Écouter la réponse de l’assistante",()=>{cancel();options.read()});read.disabled=true;
 const pause=btn("Pause",()=>options.pause()),resume=btn("Reprendre",()=>options.resume()),stop=btn("Arrêter la lecture",()=>options.stop());pause.disabled=resume.disabled=stop.disabled=true;
 const fallback=el("div");fallback.hidden=true;
 fallback.append(el("p","La voix du téléphone peut utiliser une synthèse en ligne. En choisissant cette option, vous autorisez la lecture de la réponse par ce service."),btn("Utiliser la voix du téléphone",()=>options.system()));
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const dictation=createQuestionDictation(Recognition,q=>{if(options.canUse())options.question(q)},(state,msg)=>{status.textContent=msg;speak.disabled=state==="listening";end.disabled=state!=="listening"},options.canUse);
 if(!Recognition){notice.textContent="Pour dicter votre question, utilisez le microphone du clavier de votre téléphone.";speak.disabled=true;}
 controls.append(speak,end,read,pause,resume,stop);block.append(notice,controls,status,playback,fallback);form.after(block);
 const link=el("link");link.rel="stylesheet";link.href=new URL("./executive-voice-input.css",import.meta.url);const release=new URL(import.meta.url).search;if(release)link.href+=release;document.head.append(link);
 return {cancel,setAnswer(has){read.disabled=!has},update(state,msg){playback.textContent=msg;pause.disabled=state!=="playing";resume.disabled=state!=="paused";stop.disabled=state==="idle";fallback.hidden=state!=="unavailable"}};
}
