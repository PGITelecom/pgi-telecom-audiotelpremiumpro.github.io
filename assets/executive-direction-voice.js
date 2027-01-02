/* Private local French speech. Android engines can cancel, not pause the active utterance.
 * On those devices finish a very short spoken group before pausing; never replay completed groups. */
export function speechGroups(parts){
 const result=[];
 for(const source of parts){
  const words=source.trim().split(/\s+/);let buffer=[];
  for(let i=0;i<words.length;i++){
   const w=words[i];buffer.push(w);const next=words[i+1]||"";
   const joined=buffer.join(" ");
   // Preserve amounts such as 1 250,00 euros, percentages, and grouped digits.
   const number=/\d$/.test(w)&&(/^[\d,.]+$/.test(next)||/^(euros?|pour)$/i.test(next))||/^pour$/i.test(w)&&/^cent[,.!?;:]?$/i.test(next);
   if(!number&&(/[.!?;:,]$/.test(w)&&buffer.length>=3||buffer.length>=7||joined.length>=62)){result.push(joined);buffer=[];}
  }
  if(buffer.length)result.push(buffer.join(" "));
 }
 return result;
}
export function createDirectionVoice(engine,Utterance,onStatus=()=>{},options={}){
 let job=null,pending=null,run=0,mode="idle",timer=null,listener=null;
 const android=options.android??/Android/i.test(globalThis.navigator?.userAgent||"");
 const supportsNative=!android&&typeof engine?.pause==="function"&&typeof engine?.resume==="function";
 const status=(state,message)=>{mode=state;onStatus(state,message);};
 const voices=()=>{try{return engine?.getVoices()||[];}catch{return [];}};
 const fr=v=>/^fr(?:[-_]|$)/i.test(String(v?.lang));
 const select=(list,local)=>list.find(v=>(!local||v.localService===true)&&/^fr[-_]fr$/i.test(v.lang))||list.find(v=>(!local||v.localService===true)&&fr(v));
 const clearWait=()=>{clearTimeout(timer);timer=null;if(listener){engine?.removeEventListener?.("voiceschanged",listener);listener=null;}};
 function cancel(){try{engine.cancel();if(engine.paused)engine.resume?.()}catch{}}
 const stop=(message="Lecture arrêtée.")=>{const own=!!job;job=null;pending=null;++run;clearWait();if(own)cancel();status("idle",message);};
 function next(){
  if(!job||mode!=="playing")return;const j=job;
  if(j.index>=j.parts.length){job=null;status("idle","Lecture terminée.");return;}
  const r=++run,base=j.offset,u=new Utterance(j.parts[j.index].slice(base));if(j.voice)u.voice=j.voice;u.lang=String(j.voice?.lang||"fr-FR").replace(/_/g,"-");u.rate=.85;j.nativePaused=false;j.interrupted=false;j.started=false;
  const current=()=>run===r&&job===j;
  const mark=e=>{if(current()&&Number.isInteger(e?.charIndex)&&e.charIndex>=0&&e.charIndex<j.parts[j.index].length-base)j.mark=Math.max(j.mark,base+e.charIndex);};
  u.onstart=()=>{if(current())j.started=true;};
  u.onboundary=e=>{if(e.name==="word")mark(e);};u.onpause=mark;
  u.onend=()=>{
   if(!current())return;
   if(mode==="paused"&&j.nativePaused){j.interrupted=true;j.offset=j.mark;return;}
   if(mode!=="playing"&&mode!=="pause_pending")return;
   j.index++;j.offset=j.mark=0;
   if(j.index>=j.parts.length){job=null;status("idle","Lecture terminée.");return;}
   if(mode==="pause_pending"){status("paused","Lecture en pause. Reprise au groupe de mots suivant.");return;}
   next();
  };
  u.onerror=()=>{if(!current())return;if(mode==="paused"&&j.nativePaused){j.interrupted=true;j.offset=j.mark;return;}if(mode==="pause_pending"){j.offset=j.mark;status("paused","Lecture interrompue. Reprise au dernier mot repéré.");return;}stop("Lecture interrompue. Vérifiez la synthèse vocale du téléphone.");};
  try{engine.speak(u);}catch{if(current())stop("Lecture interrompue.");}
 }
 function start(parts,voice){
  clearWait();pending=null;job={voice,parts:supportsNative?parts:speechGroups(parts),index:0,mark:0,offset:0,native:supportsNative};status("playing","Lecture en cours.");next();
 }
 function unavailable(parts){clearWait();pending=parts;status("unavailable","Aucune voix française hors connexion détectée. Vous pouvez utiliser la voix du téléphone ci-dessous.");}
 function recover(j){++run;cancel();j.offset=j.mark;j.native=false;j.nativePaused=false;j.interrupted=false;next();}
 voices();
 return {
  play(parts){
   stop();if(!engine||!Utterance)return status("idle","Synthèse vocale non prise en charge.");
   const cleaned=parts.filter(p=>typeof p==="string"&&p.trim()).map(p=>p.replace(/€/g," euros").replace(/%/g," pour cent").replace(/\bTTC\b/g,"toutes taxes comprises").replace(/\bHT\b/g,"hors taxes"));
   if(!cleaned.length)return status("idle","Aucun bilan à lire.");
   const list=voices(),local=select(list,true);if(local){start(cleaned,local);return;}
   if(list.length){unavailable(cleaned);return;}
   const request=++run,deadline=Date.now()+2200;
   const check=()=>{if(request!==run||mode!=="loading")return;const available=voices(),found=select(available,true);if(found){start(cleaned,found);return;}if(Date.now()>=deadline){unavailable(cleaned);return;}clearTimeout(timer);timer=setTimeout(check,200);};
   status("loading","Recherche de la voix française…");listener=check;engine.addEventListener?.("voiceschanged",listener);check();
  },
  playSystem(){if(mode!=="unavailable"||!pending)return;const parts=pending,list=voices();start(parts,select(list,true)||select(list,false)||null);},
  pause(){
   if(mode!=="playing"||!job)return;const j=job;
   if(j.native){j.nativePaused=true;status("paused","Lecture en pause.");try{engine.pause();if(engine.paused!==false||j.interrupted)return;}catch{}j.native=false;j.nativePaused=false;}
   status("pause_pending","Pause demandée. Fin du groupe de mots en cours…");
  },
  resume(){
   if(!job)return;const j=job;if(mode==="pause_pending"){status("playing","Lecture en cours.");return;}
   if(mode!=="paused")return;status("playing","Lecture en cours.");
   if(j.nativePaused){j.nativePaused=false;if(j.interrupted){recover(j);return;}try{engine.resume();if(job!==j)return;if(engine.paused===true||j.started&&engine.speaking===false&&engine.pending===false)recover(j);return;}catch{recover(j);return;}}
   next();
  },
  stop,get mode(){return mode;}
 };
}
