// Internal cockpit presentation only. No operational action or customer access.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const catalog=Object.freeze({
 profit:["Rentabilité","Finance","finance","Contrôler la contribution des appels et les coûts manquants."],
 cash:["Trésorerie","Finance","accounting","Rapprocher les échéances et le solde bancaire authentifié."],
 disputes:["Litiges et recouvrement","Finance","finance","Rassembler les pièces et examiner les écarts de règlement."],
 retention:["Fidélisation","Clients","wholesale","Examiner les baisses de trafic sans conclure à un départ client."],
 sales:["Intelligence commerciale","Clients","wholesale","Qualifier les opportunités CRM et leurs coûts d’acquisition."],
 offer:["Offres et contrats","Finance","wholesale","Contrôler les coûts complets et les conditions contractuelles."],
 healing:["Continuité de service","Réseau","system","Vérifier le secours disponible avant toute bascule autorisée."],
 network:["Capacité et qualité","Réseau","system","Contrôler la télémétrie et les capacités réelles de pointe."],
 fraud:["Anomalies de trafic","Réseau","system","Examiner les volumes inhabituels ; aucune fraude présumée."],
 recovery:["Sauvegardes et reprise","Réseau","system","Vérifier une preuve de restauration et les délais constatés."],
 connector:["Connecteurs opérateurs","Réseau","carriers","Qualifier les profils, connexions et recettes opérateurs."],
 customer:["Performance client","Clients","wholesale","Examiner les données individuelles accessibles et comparables."],
 support:["Support","Clients","wholesale","Traiter les tickets prioritaires et les délais dépassés."],
 regulatory:["Conformité","Conformité","wholesale","Vérifier les sources officielles et les obligations applicables."],
 competition:["Veille concurrentielle","Conformité","wholesale","Comparer les offres publiques et leurs conditions réelles."]
});
const states={automatic_recorded_review:["Analyse enregistrée","ok"],automatic_partial_review:["Analyse partielle","partial"],waiting_evidence:["Données manquantes","wait"],waiting_external_evidence:["Source externe requise","wait"],not_observed:["Non observé","neutral"]};
const actionLabels={restore_evidence:"Rétablir la source de données",complete_allocations:"Compléter les coûts et allocations des appels",duplicate_allocations:"Vérifier les allocations multiples",negative_contribution:"Examiner les appels à contribution négative",overdue_review:"Rapprocher les échéances avec les encaissements",complete_statements:"Compléter les relevés incomplets",disputed_statements:"Examiner les relevés contestés",carrier_expiry:"Vérifier les échéances des contrats opérateurs",interconnection_expiry:"Vérifier les échéances d’interconnexion",number_expiry:"Vérifier les échéances des attributions",standby_review:"Vérifier la disponibilité du secours",profit_evidence_missing:"Compléter les données financières des appels",profit_signal_review:"Examiner les anomalies de contribution",dispute_evidence_missing:"Compléter les pièces de rapprochement",dispute_candidate_review:"Examiner les dossiers de règlement",retention_history_missing:"Constituer un historique de trafic comparable",traffic_decline_review:"Examiner la baisse d’activité",fraud_history_missing:"Constituer un historique de référence",unusual_volume_review:"Examiner le volume inhabituel",route_evidence_missing:"Qualifier les routes opérateurs",connector_evidence_missing:"Qualifier les profils et connexions",connector_acceptance_required:"Confirmer la recette des connecteurs",support_evidence_missing:"Rétablir les indicateurs du support",support_priority_review:"Traiter les tickets prioritaires",customer_evidence_missing:"Compléter les indicateurs de performance",source_review_required:"Examiner le signal de la source",qualified_source_required:"Compléter les preuves nécessaires"};
export function actionDescription(t){
 const axis=String(t?.source||"").replace(/^auto_/,""),entry=Object.hasOwn(catalog,axis)?catalog[axis]:null;
 const label=Object.hasOwn(actionLabels,t?.code)?actionLabels[t.code]:"Contrôle à examiner";
 return {label,detail:entry?.[3]||"Examiner les pièces et données de la source avant toute décision.",view:entry?.[2]||({revenue:"finance",settlement:"finance",routes:"carriers"}[axis]||"wholesale")};
}
export function engineRows(axes=[]){
 return Object.entries(catalog).map(([axis,[label,group,view,detail]])=>{
  const r=axes.find(x=>x.axis===axis),state=r&&Object.hasOwn(states,r.status)?r.status:"not_observed";
  return {axis,label,group,view,detail,state,status:states[state][0],tone:states[state][1],signals:Number.isSafeInteger(r?.signals)&&r.signals>=0?r.signals:null};
 });
}
export function engineSection(s){
 const rows=engineRows(s?.axes||[]),observed=rows.filter(r=>r.state.startsWith("automatic_")).length,partial=rows.filter(r=>r.state==="automatic_partial_review").length;
 const e=s?.outcomes?.economics,r=s?.outcomes?.recurrence;
 const economic=e&&typeof e.delta_recorded_contribution_ht==="string"?esc(e.delta_recorded_contribution_ht.replace(".",","))+" € HT":"N/D";
 const history=Array.isArray(s?.history)?s.history:[];
 return '<p><b>'+observed+'/15</b> moteurs avec observation automatique, dont '+partial+' partielle(s). Aucun statut ne vaut autorisation d’exécution externe.</p><div class="pgi-engine-list">'+rows.map(x=>'<article><div><b>'+esc(x.label)+'</b><small>'+esc(x.group)+' · '+esc(x.status)+(x.signals===null?"":" · "+x.signals+" signal(s)")+'</small></div><p>'+esc(x.detail)+'</p><button class="secondary-btn" data-exec-view="'+esc(x.view)+'" type="button">Consulter</button></article>').join("")+'</div><h3>Résultats économiques observés</h3><p>Variation de contribution enregistrée : <b>'+economic+'</b>. Comparaison de deux journées documentées consécutives uniquement ; ni bénéfice net, ni gain causal attribué à un moteur.</p><p>Signaux persistants : '+esc(r?.persistent??"N/D")+' · non réobservés : '+esc(r?.not_reobserved??"N/D")+'. Une absence de signal ne prouve pas sa résolution.</p><details><summary>Historique des revues (14 jours)</summary>'+(history.length?'<div class="pgi-engine-history">'+history.map(h=>'<p><b>'+esc(h.date)+'</b> · '+esc(h.observed)+' moteurs observés · '+esc(h.signals)+' signaux dont '+esc(h.critical)+' critiques</p>').join("")+'</div>':'<p>Aucun historique disponible.</p>')+'</details>';
}
