(()=>{"use strict";
const section=document.querySelector(".preferred-source-section");
if(!section||navigator.globalPrivacyControl===true)return;
const host=section.querySelector("[google-favorites-btn]"),fallback=section.querySelector("[data-google-favorites-fallback]"),consent=section.querySelector("[data-google-favorites-consent]"),toggle=section.querySelector("[data-google-favorites-enable]"),status=section.querySelector("[data-google-favorites-status]");
if(!host||!fallback||!consent||!toggle||!status)return;
let activated=false,settled=false;
consent.hidden=false;
function finish(ok){
  if(settled)return;
  settled=true;
  if(ok){fallback.hidden=true;host.hidden=false;status.textContent="Version interactive activée.";}
  else{host.hidden=true;fallback.hidden=false;status.textContent="Le lien direct reste disponible.";}
  toggle.disabled=false;toggle.textContent="Désactiver la version interactive Google";
}
toggle.addEventListener("click",()=>{
  if(activated){location.reload();return;}
  if(navigator.globalPrivacyControl===true)return;
  activated=true;toggle.disabled=true;status.textContent="Chargement du bouton Google…";
  const script=document.createElement("script");script.async=true;script.src="https://news.google.com/swg/js/v1/publisher.js";script.referrerPolicy="no-referrer";
  script.addEventListener("error",()=>finish(false),{once:true});
  script.addEventListener("load",()=>{
    let remaining=30;
    function inspect(){
      if(settled)return;
      if(host.shadowRoot?.querySelector("publisher-md-outlined-button")){finish(true);return;}
      if(--remaining>0)setTimeout(inspect,150);else finish(false);
    }
    inspect();
  },{once:true});
  document.head.appendChild(script);setTimeout(()=>finish(false),8000);
});
})();
