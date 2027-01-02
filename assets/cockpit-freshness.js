// Lightweight staff-only fallback; existing SSE and foreground refresh remain the fast path.
export function shouldRefreshCockpit({authorized,demo,hidden,active,editing,voice,playing,direct,elapsed}){
 return authorized===true&&!demo&&!hidden&&!editing&&!voice&&!playing&&!direct&&elapsed>=300000&&["overview","calls","finance","experts","carriers","system","accounting"].includes(active);
}
export function startCockpitFreshness(getContext){
 let last=Date.now();
 window.addEventListener("pgi:dashboard-loaded",()=>{last=Date.now()});
 window.addEventListener("pgi:executive-logout",()=>{last=Date.now()});
 setInterval(()=>{
  const c=getContext(),a=document.activeElement,view=document.querySelector(".view.active")?.id?.replace(/^view-/,"");
  const ready=shouldRefreshCockpit({authorized:c?.authorized,demo:c?.demo,hidden:document.hidden,active:view,editing:a?.matches("input,textarea,select,[contenteditable=true]"),voice:!!(a?.closest("#pgi-direction-assistant")||document.querySelector("#pgi-direction-assistant [aria-pressed=true]")||window.speechSynthesis?.speaking||window.speechSynthesis?.paused),playing:Array.from(document.querySelectorAll("audio")).some(x=>!x.paused&&!x.ended),direct:view==="accounting"&&!!document.querySelector("[data-direct-sva-unit-root]"),elapsed:Date.now()-last});
  if(!ready)return;
  last=Date.now();window.dispatchEvent(new CustomEvent("pgi:command",{detail:{id:"refresh"}}));
 },60000);
}