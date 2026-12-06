// Admin cockpit only: local aggregate preview of a private offline management report.
// No fetch, storage, upload, network action, HTML interpretation or authorization.
const bad=()=>{throw new TypeError("DIRECT_SVA_LOCAL_REPORT_INVALID");};
const count=x=>Number.isSafeInteger(x)&&x>=0;
const safeDate=x=>typeof x==="string"&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
export function summarizeLocalDirectSvaReport(r){
 if(!r||typeof r!=="object"||["activation_authorized","production_configuration_changed","number_allocation_authorized","payout_authorized","automatic_provisioning_enabled"].some(k=>r[k]!==false))bad();
 const c=r.commercial,g=r.regulatory,a=r.internal_assurance,o=r.operating_controls;
 if(c?.business_unit!=="direct_sva"||c.currency!=="EUR"||c.kind!=="documentary_scenario_not_actual_profit"||c.selection_authorized!==false||c.activation_authorized!==false||c.payout_authorized!==false||!safeDate(c.as_of)||!Array.isArray(c.offers)||c.offers.length>100||!Array.isArray(c.review_candidates)||c.review_candidates.length>c.offers.length||!count(g?.evidence_verified)||!count(g?.evidence_required)||g.evidence_verified>g.evidence_required)bad();
 if(o?.execution_authorized!==false)bad();
 if(a!=null&&(a.kind!=="internal_documentary_assurance"||a.as_of!==c.as_of||a.external_message_authorized!==false||a.activation_authorized!==false||a.payout_authorized!==false||a.evidence_independently_authenticated!==false||!count(a.documented_count)||!count(a.required_count)||a.documented_count>a.required_count||!Array.isArray(a.actions)||a.actions.length>1000))bad();
 const money=x=>x==null?"N/D":count(x)?new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"}).format(x/100):bad();
 const l=o.liquidity, d=o.cdr_review;
 if(l!=null&&(l.kind!=="13_week_cash_scenarios_not_actual_bank_balance"||l.as_of!==c.as_of||l.third_party_spendable_by_pgi!==false||l.payout_authorized!==false))bad();
 if(d!=null&&(d.source_authenticated!==false||d.payout_authorized!==false))bad();
 return Object.freeze({date:c.as_of,regulatory:g.evidence_verified+" / "+g.evidence_required,offers:c.offers.length,candidates:c.review_candidates.length,internal:a==null?"N/D":a.documented_count+" / "+a.required_count,actions:a==null?"N/D":a.actions.length,stressFunding:money(l?.stress?.additional_own_funding_minor),cdrShortfall:money(d?.possible_shortfall_minor)});
}
export function mountLocalDirectSvaReport(root){
 if(!root||root.dataset.dsLocalMounted==="true")return;
 root.dataset.dsLocalMounted="true";
 const make=(tag,cls,label)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(label)e.textContent=label;return e;};
 const h=make("h3","","Revue interne de direction (fichier local)");
 const note=make("p","ds-note","Importer le rapport JSON confidentiel généré hors ligne. Résumé uniquement dans ce navigateur, sans envoi ni sauvegarde. Déclarations documentaires non authentifiées ; aucun feu vert.");
 const input=make("input","ds-input","");input.type="file";input.accept=".json,application/json";input.setAttribute("aria-label","Choisir un rapport de direction JSON local");
 const clear=make("button","ds-button","Effacer l'aperçu");clear.type="button";
 const status=make("p","ds-note","Aucun rapport chargé.");status.setAttribute("aria-live","polite");
 const cards=make("div","ds-list","");let generation=0;
 const reset=()=>{generation++;input.value="";cards.replaceChildren();status.textContent="Aucun rapport chargé.";};
 clear.addEventListener("click",reset);
 input.addEventListener("change",async()=>{
  const ticket=++generation;cards.replaceChildren();status.textContent="Lecture locale…";
  try{
   const file=input.files?.[0];if(!file||file.size>2*1024*1024||file.size===0)bad();
   const summary=summarizeLocalDirectSvaReport(JSON.parse(await file.text()));
   if(ticket!==generation||!root.isConnected)return;
   for(const [label,value] of [["Date du rapport",summary.date],["Pièces réglementaires déclarées",summary.regulatory],["Offres analysées",summary.offers],["Candidats à revue",summary.candidates],["Contrôles internes documentés",summary.internal],["Actions à examiner",summary.actions],["Besoin de trésorerie en stress",summary.stressFunding],["Écart potentiel de collecte",summary.cdrShortfall]]){
    const row=make("div","","");row.append(make("strong","",label+" : "),document.createTextNode(String(value)));cards.append(row);
   }
   status.textContent="Aperçu local non authentifié. Activation et reversements non autorisés.";
  }catch{if(ticket===generation&&root.isConnected)status.textContent="Rapport absent, trop volumineux ou incompatible. Aucun résultat affiché.";}
  finally{if(ticket===generation)input.value="";}
 });
 root.replaceChildren(h,note,input,clear,status,cards);
}
