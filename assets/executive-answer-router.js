/* Targeted, read-only answers. Never manufacture a metric or mix periods/currencies. */
const normalize=q=>String(q??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[’']/g," ").replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim();
const number=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))?Number(v):null;
const format=v=>number(v)===null?"non disponible":new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(number(v));
const euros=(v,c)=>{if(number(v)===null||!/^[A-Z]{3}$/.test(c||""))return "non disponible";try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:c}).format(number(v))}catch{return "non disponible"}};
export function requestedPeriod(q){
 q=normalize(q);
 if(/\bavant hier\b/.test(q))return "custom";
 if(/\bhier\b/.test(q))return "yesterday";
 if(/mois dernier|mois precedent|le mois passe/.test(q))return "last_month";
 if(/semaine derniere|semaine precedente|la semaine passee/.test(q))return "last_week";
 if(/aujourd hui|ce jour|depuis ce matin|de la journee|ce matin/.test(q))return "today";
 if(/(?:7|sept)(?: derniers)? jours/.test(q))return "7d";
 if(/cette semaine|depuis lundi/.test(q))return "week";
 if(/ce mois|mois en cours|depuis le debut du mois/.test(q))return "month";
 if(/cette annee|depuis le debut de l annee/.test(q))return "year";
 return null;
}
const periodNames={today:"aujourd’hui",week:"cette semaine","7d":"sur les sept derniers jours",month:"ce mois",year:"cette année",custom:"sur la période sélectionnée",last_month:"le mois dernier",last_week:"la semaine dernière",yesterday:"hier"};
const accountKeys={today:"new_accounts_today",week:"new_accounts_week","7d":"new_accounts_7d",month:"new_accounts_month",year:"new_accounts_year",last_month:"new_accounts_last_month",last_week:"new_accounts_last_week",yesterday:"new_accounts_yesterday"};
export function targetedDirectionAnswer(question,c,s,report,now=Date.now()){
 const q=normalize(question).replace(/^(bonjour|bonsoir|salut) (?=.+)/,""),raw=c.assistantStats||{},o=report.operational?s.operations:null,period=requestedPeriod(q),scope=periodNames[c.period]||"sur la période sélectionnée",p=scope+", marché "+(c.market||"tous marchés");
 const exact=()=>!period||period===c.period;
 const mismatch=()=>["Choisissez la période demandée dans les filtres du cockpit, puis reposez votre question."];
 const metric=(label,key,suffix="")=>!exact()?mismatch():!report.scopeOK?["Je n’ai pas les données actualisées "+p+". Cliquez sur Actualiser la synthèse."]:[label+" "+p+" : "+format(raw[key])+(number(raw[key])===null?"":suffix)+"."];
 const finance=(label,key,detail="")=>!exact()?mismatch():!report.scopeOK?["Les chiffres "+p+" ne sont pas actualisés."]:number(raw.calls_total)===0&&number(raw[key])===0?[label+" "+p+" : aucun montant enregistré, aucun appel."]:(raw.mixed_currency!==false||number(raw.currency_count)!==1)?["Je ne peux pas additionner ces montants : la devise unique n’est pas confirmée."]:[label+" "+p+" : "+euros(raw[key],raw.currency)+"."+detail];
 const op=(label,key,detail="")=>!o?[label+" : les données opérationnelles ne sont pas actualisées."]:[label+" : "+format(o[key])+". "+detail];
 if(!q||/^(bonjour|bonsoir|salut|coucou|hello)$/.test(q))return ["Bonjour. Je suis votre assistant de direction Audiotel Premium Pro. Posez-moi une question précise sur votre activité ou votre entreprise."];
 if(/^(merci|super|parfait|ok|d accord|tres bien)$/.test(q))return ["Avec plaisir."];
 if(/tu m entends|vous m entendez|m entends tu|est ce que tu m entends|tu es la|vous etes la/.test(q))return ["Oui, votre question m’est bien parvenue."];
 if(/quelle heure|quel jour sommes nous|quelle date/.test(q))return ["Nous sommes le "+new Intl.DateTimeFormat("fr-FR",{dateStyle:"full",timeStyle:"short",timeZone:"Europe/Paris"}).format(new Date(now))+" à Paris."];
 if(/qui es tu|qui etes vous|comment t appelles|comment tu t appelles|ton nom/.test(q))return ["Je suis l’assistant de direction d’Audiotel Premium Pro. Je réponds à partir des informations vérifiées du cockpit et je peux les lire à voix haute."];
 if(/webhook|\bstripe\b/.test(q))return ["Le statut de livraison des webhooks ou le solde Stripe ne figure pas dans mes données actuelles. La rubrique Comptabilité permet de consulter les écritures disponibles, sans confondre paiement et reversement."];
 if(/visiteur|\bvisites?\b|trafic du site|google|seo|referencement|impression|clic|conversion|prospect|lead/.test(q))return ["Les statistiques de fréquentation, de référencement et d’acquisition ne sont pas intégrées à cette synthèse. Je ne peux pas donner un nombre de visiteurs ou de prospects sans source vérifiée."];
 if(/solde bancaire|compte bancaire|tresorerie|argent disponible|sur (mon|le) compte/.test(q))return ["Le solde de votre compte bancaire n’est pas raccordé à cette synthèse. Les montants des services ne représentent pas la trésorerie disponible."];
 if(/revenu recurrent|\bmrr\b|abonnement.*(rapporte|revenu|chiffre)/.test(q))return ["Le revenu récurrent des abonnements n’est pas consolidé dans les données disponibles."];
 if(/facture|\bfec\b|comptabilite|\bjournal comptable\b/.test(q)&&!/automatis|derniere|dernier|execution|job/.test(q))return ["Les écritures, factures et journaux se consultent dans Comptabilité. Je n’ai pas actuellement leur nombre détaillé dans cette synthèse."];
 if(/portabilit|portage|transfert de numero/.test(q)){
  if(/termine|effectu|reussi|finalis/.test(q))return op("Portages terminés sur les trente derniers jours","completed_ports_30d","Tous marchés.");
  if(/temps|duree|delai|combien de temps/.test(q))return op("Durée moyenne observée en heures sur les trente derniers jours","mean_port_hours_30d","Il s’agit des portages terminés, pas d’un délai garanti.");
  if(/bloqu|probleme|echec/.test(q))return op("Portabilités actuellement bloquées","blocked_ports","Tous marchés.");
  if(/retard|depasse/.test(q))return op("Portabilités dont la date planifiée est dépassée","missed_scheduled_ports","Tous marchés.");
  if(/combien|nombre|ouvert|en cours/.test(q))return op("Portabilités ouvertes","open_ports","Tous marchés.");
 }
 if(/\bkyc\b|dossier.*(verifier|identite)|verification.*client/.test(q))return op("Dossiers KYC à vérifier","pending_kyc","Tous marchés.");
 if(/client|compte|inscri|ouverture/.test(q)&&!/bilan|activite|service|question|analyse/.test(q)){
  if(/attente|pending|a traiter|valider/.test(q))return op("Comptes clients en attente","pending_accounts","Tous marchés.");
  if(/actif|active|en service/.test(q))return op("Comptes clients au statut actif","active_accounts","Tous marchés. Ce statut ne prouve pas un encaissement.");
  if(period||/nouveau|nouvelle|inscri|acquis|arrive|ouvert/.test(q)){
   const key=accountKeys[period||"today"];if(!key||/avant hier/.test(q))return ["Je n’ai pas le nombre de nouveaux comptes pour cette période exacte."];
   if(!o||number(o[key])===null)return ["Les nouveaux clients ne sont pas mesurés pour cette période dans les données actuellement disponibles."];
   return op("Nouveaux comptes clients créés "+periodNames[period||"today"],key,"Tous marchés ; comptes enregistrés, pas nécessairement payants.");
  }
  if(/combien|nombre|total|j ai|avons/.test(q))return op("Comptes clients enregistrés au total","total_accounts","Tous marchés ; leur statut actif ou en attente est distinct.");
 }
 if(/abandon|raccroch/.test(q)&&/appel|taux|combien|nombre|pourcentage/.test(q)){
  if(/taux|pourcentage|proportion/.test(q)){if(!exact())return mismatch();if(!report.scopeOK||number(raw.calls_total)<=0||number(raw.calls_abandoned)===null)return ["Le taux d’abandon ne peut pas être calculé sans appels enregistrés."];return ["Taux d’abandon "+p+" : "+format(number(raw.calls_abandoned)/number(raw.calls_total)*100)+" %."];}
  return metric("Appels abandonnés","calls_abandoned");
 }
 if(/appel.*(echec|echoue|rate|manque|perdu)|echec.*appel/.test(q))return metric("Appels en échec","calls_failed");
 if(/appel.*(abouti|connect|repondu|decroche)|combien.*decroche/.test(q))return metric("Appels aboutis","calls_connected");
 if(/taux.*(reponse|decroche)|\basr\b/.test(q)){if(!exact())return mismatch();if(report.scopeOK&&number(raw.calls_total)===0)return ["Aucun appel enregistré "+p+" : le taux de réponse n’est pas calculable."];return metric("Taux de réponse","asr_percent"," %");}
 if(/minute|duree.*factur/.test(q)&&!/portabilit/.test(q))return metric("Minutes facturables","billable_minutes");
 if(/appel|communication/.test(q)&&/combien|nombre|total|rec[uç]|effectu|enregistr|j ai/.test(q))return metric("Appels enregistrés","calls_total");
 if(/reversement|reversee|reverser/.test(q)){
  if(/paye|verse|recu|encaisse/.test(q)&&!/attendu|confirm/.test(q))return finance("Reversements HT payés","paid_payout_ht");
  if(/confirm/.test(q))return finance("Reversements HT confirmés","confirmed_payout_ht");
  return finance("Reversements HT attendus","expected_payout_ht");
 }
 if(/marge|benefice|profit|rentabilite|net rapporte/.test(q)&&!/bilan|analyse/.test(q))return finance("Contribution télécom HT","estimated_margin_ht"," Avant charges générales et impôts.");
 if(/chiffre d affaire|chiffre|\bca\b|combien.*(rapporte|gagne|revenu)|montant.*service|revenu|recette/.test(q)&&!/bilan|analyse/.test(q)){
  if(/encaisse|argent recu|paye|paiement/.test(q))return ["Je ne dispose pas du total des encaissements bancaires ou Stripe. Je peux donner séparément le montant des services facturables."];
  return finance("Montant des services TTC","generated_revenue_ttc"," Ce n’est pas un solde bancaire.");
 }
 if(/travaux.*(echu|retard)|file.*attente|job.*retard/.test(q))return op("Travaux opérationnels échus","due_work");
 if(/api.*operateur|operateur.*(connect|pret)|combien.*operateur/.test(q))return op("Connexions API opérateurs déclarées prêtes","recorded_api_connections","La recette opérateur réelle reste distincte.");
 if(/(derniere|dernier|echec|reussite|execute|execution|automatis|fonctionne).*(comptabilite|portabilite|bilan quotidien)|(comptabilite|portabilite|bilan quotidien).*(automatis|derniere|dernier|execution|fonctionne)/.test(q)){
  const key=/comptabilite/.test(q)?"accounting":/portabilite/.test(q)?"portability":"daily_report";
  const label={accounting:"Comptabilité",portability:"Portabilité",daily_report:"Bilan quotidien"}[key];const line=report.groups.supervision.find(x=>x.startsWith(label+"."));
  return line?[line]:["Je n’ai pas de preuve d’exécution récente pour "+label.toLowerCase()+"."];
 }
 if(/que dois je faire|quoi faire|priorit|que faire|conseil|ameliore|probleme/.test(q))return report.groups.priorites.slice(0,3);
 if(/comment va|comment se porte|est ce que (le site|l entreprise|audiotel) fonctionne|ou en est|comment ca se passe/.test(q)){const out=[];if(o&&number(o.total_accounts)!==null)out.push("Nous avons "+format(o.total_accounts)+" comptes clients enregistrés, dont "+format(o.active_accounts)+" actifs et "+format(o.pending_accounts)+" en attente.");if(report.scopeOK)out.push("Appels enregistrés "+p+" : "+format(raw.calls_total)+".");return out.length?out.concat(report.groups.priorites.slice(0,1)):["Je n’ai pas les données actualisées pour établir l’état de l’entreprise."];}
 if(/pourquoi.*(pas.*client|aucun client|pas de vente)|comment.*(avoir|attirer|trouver).*client/.test(q))return ["Les causes commerciales ne peuvent pas être établies à partir des seuls comptes inscrits. Il faut comparer le trafic, les demandes et les conversions. "+(o&&number(o.pending_accounts)!==null?"Il y a actuellement "+format(o.pending_accounts)+" comptes en attente à examiner.":"Je n’ai pas de chiffre actualisé sur les comptes en attente.")];
 if(/comment fonctionne (audiotel|le service|un numero)|c est quoi (un numero|audiotel)|quel service/.test(q))return ["Audiotel Premium Pro permet aux professionnels de gérer des numéros SVA, leurs appels, la portabilité et les reversements. Pour un tarif contractuel précis, consultez le catalogue de l’offre."];
 return null;
}
