
;(()=>{
 const anchor=document.getElementById("simulateur");if(!anchor)return;
 anchor.insertAdjacentHTML("beforeend",`<section id="vercel-sva-diagnostic" class="hero-savings" hidden aria-labelledby="vercel-sva-title">
 <div class="hero-savings-head"><span class="vd-kicker">ANALYSE PERSONNALISÉE <b class="vd-badge">IA V.</b></span><strong id="vercel-sva-title">Votre diagnostic de reversement offert<time id="vd-date" hidden></time></strong></div>
 <p class="vd-intro">Vous exploitez déjà un numéro SVA ? Mesurez ce que chaque minute vous rapporte réellement et découvrez les points à vérifier avant de changer d’opérateur.</p>
 <form id="vercel-sva-form" autocomplete="off">
  <div class="hero-savings-fields">
   <div class="field"><label for="vd-minutes">Minutes facturées par mois</label><input id="vd-minutes" type="number" inputmode="numeric" min="1" max="10000000" step="1" required></div>
   <div class="field"><label for="vd-reversement">Reversement mensuel sur votre relevé (€)</label><input id="vd-reversement" type="number" inputmode="decimal" min="0" max="10000000" step="0.01" required></div>
   <div class="field"><label for="vd-fees">Frais récurrents à déduire (€)</label><input id="vd-fees" type="number" inputmode="decimal" min="0" max="1000000" step="0.01" required></div>
   <div class="field"><label for="vd-goal">Votre priorité</label><select id="vd-goal"><option value="reversement">Améliorer mon reversement</option><option value="portabilite">Étudier ma portabilité</option><option value="frais">Réduire mes frais</option><option value="conditions">Vérifier mes conditions</option></select></div>
  </div>
  <p class="hero-savings-note">N’indiquez aucun nom, numéro de téléphone, e-mail ou contrat. Renseignez des montants sur une base fiscale identique et prenez garde à ne pas déduire deux fois les frais.</p>
  <label class="vd-consent"><input type="checkbox" id="vd-consent" required><span>J’accepte de transmettre ces seules données chiffrées à l’IA V. pour établir ce diagnostic.</span></label>
  <details class="vd-privacy"><summary>À propos du traitement des données</summary><p>Les données chiffrées sont analysées via Vercel AI Gateway et le modèle Gemini de Google. Aucun nom, téléphone, e-mail ou contrat n’est demandé. <a href="/confidentialite/">Politique de confidentialité</a>.</p></details>
  <div class="vd-actions"><button class="btn primary" id="vd-button" type="submit">Analyser ma situation</button></div>
 </form>
 <div id="vd-result" aria-live="polite" hidden></div>
</section>`);
 const panel=document.getElementById("vercel-sva-diagnostic");if(!panel)return;
 const dateNode=document.getElementById("vd-date"),dayFormat=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",day:"numeric",month:"long",year:"numeric"}),isoFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"});
 function refreshDate(){const now=new Date(),parts=Object.fromEntries(isoFormat.formatToParts(now).map(x=>[x.type,x.value])),iso=parts.year+"-"+parts.month+"-"+parts.day;if(dateNode.dateTime!==iso){dateNode.dateTime=iso;dateNode.textContent=" au "+dayFormat.format(now);}dateNode.hidden=false;}
 refreshDate();setInterval(refreshDate,1000*60);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshDate();});window.addEventListener("pageshow",refreshDate);
 const endpoint="/api/v1/public/vercel-sva-diagnostic",form=document.getElementById("vercel-sva-form"),result=document.getElementById("vd-result"),button=document.getElementById("vd-button");
 const money=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:2});
 const rate=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:4});
 const element=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
 function render(data){
  const f=data.facts;if(!f||![f.reversement_per_minute,f.net_month,f.net_per_minute,f.sensitivity_one_cent].every(Number.isFinite)||!Array.isArray(data.recommendations)||data.recommendations.length!==2)return false;
  result.replaceChildren(element("strong",data.source==="ia_vercel"?"Diagnostic IA V.":"Diagnostic chiffré sans IA (IA momentanément indisponible)"),element("p","Votre reversement moyen : "+rate.format(f.reversement_per_minute)+" par minute."),element("p","Après les frais déclarés : "+money.format(f.net_month)+" par mois, soit "+rate.format(f.net_per_minute)+" par minute."),element("p","À volume identique, 0,01 € de différence par minute représenterait "+money.format(f.sensitivity_one_cent)+" par mois. Cet exemple de calcul vous aide à comparer les conditions à activité identique."));
  for(const rec of data.recommendations){if(typeof rec!=="string"||rec.length>500)return false;result.append(element("p",rec));}
  result.append(element("p","Comparez votre contrat avec une proposition réelle avant de décider."));
  const a=element("a","Demander une étude de portabilité");a.className="btn";a.href="/demande-ouverture/?type=portabilite";a.addEventListener("click",()=>window.PGIAnalytics?.track("select_content",{content_type:"tool",content_id:"vercel_sva_diagnostic_cta"}));result.append(a);return true;
 }
 form.addEventListener("submit",async e=>{e.preventDefault();if(!form.reportValidity()||button.disabled)return;
  const payload={minutes:Number(document.getElementById("vd-minutes").value),reversement:Number(document.getElementById("vd-reversement").value),fees:Number(document.getElementById("vd-fees").value),goal:document.getElementById("vd-goal").value,consent:document.getElementById("vd-consent").checked};
  button.disabled=true;button.setAttribute("aria-busy","true");result.hidden=false;result.textContent="Analyse en cours…";
  try{const r=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});const data=await r.json();if(!r.ok||!render(data))throw Error("unavailable");window.PGIAnalytics?.track("select_content",{content_type:"tool",content_id:"vercel_sva_diagnostic_result"});}
  catch{result.textContent="Le diagnostic est momentanément indisponible. Le simulateur ci-dessus reste utilisable.";}
  finally{button.disabled=false;button.removeAttribute("aria-busy");}
 });
 fetch(endpoint,{credentials:"same-origin",headers:{Accept:"application/json"},cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(data?.enabled===true)panel.hidden=false;}).catch(()=>{});
})();
