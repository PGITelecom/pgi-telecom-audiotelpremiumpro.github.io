# Distribution SVA : qualification et maîtrise opérationnelle

Préparation documentaire au 3 décembre 2026. Aucune autorisation de lancement, aucun engagement, aucune opération financière. Les justificatifs, tarifs négociés, identifiants, seuils et données clients restent privés.

## 1. Prestataires de paiement à instruire

La question centrale est le traitement des fonds collectés par les opérateurs télécom pour les éditeurs, et non le simple paiement de l'abonnement logiciel. L'ARCEP rappelle les conditions d'agrément ou de mandat de PSP lorsque l'opérateur encaisse des fonds pour des tiers. La qualification effective doit être obtenue par écrit.

| Piste | Capacité publique documentée | Réserve / prochaine étape |
|---|---|---|
| Opérateur collecteur et son PSP | À établir par réponse contractuelle | Priorité au circuit de règlement direct autorisé; aucun coût ou mandat présumé |
| Mangopay | Virements entrants vers wallets et sorties vers compte du titulaire | Confirmer l'admission des virements provenant d'opérateurs pour des éditeurs distincts, secteurs acceptés, mandat, tarification et identification |
| Lemonway | Virements entrants et sortants, comptes de paiement, API | Offre standard publiée : installation 5 490 EUR et accompagnement 840 EUR/mois, à écarter si une offre spécifique compatible n'est pas négociée |
| Stripe Connect | Infrastructure marketplace | Ne pas confondre abonnement existant et collecte SVA; accord écrit sur le circuit, provenance et secteurs requis |

Aucun des prestataires nommés n'est déclaré compatible SVA. Vérifier la personne morale exacte, les services autorisés et le passeport pertinent dans les registres officiels; vérifier le mandat éventuel et obtenir une validation juridique indépendante.

### Questionnaire de qualification à adresser après autorisation

Bonjour,

Notre société étudie un dispositif de règlement de recettes de services vocaux à valeur ajoutée, collectées par des opérateurs télécoms pour des éditeurs professionnels.

Votre établissement accepte-t-il ces flux entrants par virement bancaire provenant des opérateurs collecteurs, puis la répartition des fonds entre les éditeurs et la commission de notre société ? Nous souhaitons connaître les modalités réglementaires applicables, le statut requis de notre société et la possibilité d'un mandat le cas échéant.

Merci de préciser les secteurs éligibles, les obligations de connaissance client, les contrôles de provenance, le cantonnement applicable, la gestion des litiges et remboursements, les échéances et références de rapprochement, les fonctionnalités API ainsi que tous les frais, minimums et conditions de sortie.

Nous privilégions un dispositif conforme permettant de distinguer strictement les fonds des éditeurs de notre rémunération propre.

Cordialement,

Service Développement Télécom
Audiotel Premium Pro | Une solution PGI Telecom

Ce modèle n'est pas envoyé. Ne pas communiquer de seuil de rentabilité interne.

## 2. Trésorerie glissante à 13 semaines

Le nouveau moteur direct-sva-operating-controls.mjs fournit forecastDirectSvaLiquidity. Il utilise des montants en centimes EUR sur base de trésorerie et deux compartiments distincts : fonds propres et fonds de tiers. Les fonds de tiers ne couvrent jamais le besoin de financement PGI. Le scénario de stress retarde les encaissements et applique un abattement explicite aux seules recettes propres. Les sorties du même jour sont prises avant les recettes afin d'éviter une hypothèse favorable non prouvée. Les montants ne sont pas un solde bancaire observé.

Le fichier d'entrée privé fournit business_unit=direct_sva, currency=EUR, as_of, balance_reference, opening_own_cash_minor, opening_third_party_cash_minor, minimum_own_reserve_minor, stress_delay_days, stress_own_receipt_bps, complete_cash_schedule_claimed, events. Chaque événement comprend id unique, bucket (own/third_party), direction (in/out), amount_minor, due_on, basis (contractual/estimate), evidence_reference. Ne pas transformer une échéance passée en encaissement certain; instruire les retards et saisir une nouvelle échéance justifiée. Vérifier la complétude, les impôts, la TVA, les charges et les références de banque avant toute décision.

Le rapport calcule les minima, la première rupture du seuil, les besoins complémentaires et les défauts de couverture des fonds tiers. Il n'exécute aucun virement. Les sorties de tiers ne sont pas une autorisation de paiement, et les créances à venir ne sont pas des liquidités.

## 3. Rapprochement des appels et protection du revenu

compareDirectSvaCdrEvidence réutilise analyzeDirectSvaSettlement, le validateur canonique existant. Il compare deux relevés distincts de même opérateur et période, par identifiant stable de CDR, contrôle le numéro, la durée facturable, le montant de collecte et la ventilation PGI/éditeur. Il distingue les manquants, les lignes supplémentaires, les divergences et les numéros incompatibles. Les écarts positifs et négatifs sont conservés séparément. Un identifiant répété ou une ventilation invalide empêche la comparaison monétaire.

Entrée privée : business_unit, currency, expected_source_reference, reported_source_reference, expected et reported (schéma du module de règlement existant), complete_same_scope_claimed. Les sources doivent réellement être indépendantes et authentifiées par le processus de recette. Une absence de divergence dans un lot n'est pas une preuve de complétude. Le moteur canonique limite chaque lot à 500 lignes : les rapprochements volumineux nécessiteront une partition stable et le contrôle des doublons entre lots avant production. Aucun écart n'est présenté comme fraude confirmée ou créance acquise.

## 4. Inventaire des capacités existantes : ne pas dupliquer

| Chantier | Réutilisation existante | Condition de passage à l'exploitation |
|---|---|---|
| Stock ARCEP | arcep-block-planner, direct-sva-business, inventaire SQL | Décision officielle, stock réel et règles de libération |
| Fraude | competitive-intelligence, carrier-lifecycle-assurance et contrôles réglementaires | Historique réel, seuils documentés, validation humaine et procédure de recours |
| Factures opérateur | carrier-cost-assurance, telecom-autonomy-review | Contrat signé, règles d'arrondi, relevé complet |
| Qualité | service-performance-assurance, métriques opérateurs | Données comparables, fenêtre complète, SLA et couverture |
| Portabilité | carrier-lifecycle-assurance et plan d'indépendance | Autorisation, référence de portage, procédure de retour arrière |
| Recette | direct-sva-automation-rehearsal et direct-sva-launch-plan | Environnement fournisseur isolé et preuve des étapes |
| Qualification client | direct-sva-customer, contrôles d'identité et contrats existants | Vérification juridique des justificatifs, territoire, service et signalétique |
| Rentabilité | comparateur de la branche et moteurs économiques existants | Tarifs comparables, frais exhaustifs et scénarios documentés |

Ne pas appliquer les moteurs propres à audiotel_platform à des écritures direct_sva sans adaptation validée. Les règles, référentiels et données de chaque activité restent séparés.

## 5. Prochaine étape ARCEP

Lien de demande d'identifiant CE : https://extranet.arcep.fr/communications-electroniques/identifiant-ce/demande-identifiant-ce

Vérifier si l'identifiant existe déjà dans le référentiel ou dans les correspondances officielles avant toute nouvelle demande. Réunir dénomination légale, SIREN, justificatif du signataire, contacts réglementaires, prévision d'utilisation et périmètre de numérotation. Le motif d'identifiant envisagé est une demande future de ressources de numérotation, sans prétendre à une attribution. La téléprocédure d'attribution exige un dossier et une habilitation; le dépôt final ne peut pas être réputé effectué par ce document.

## 6. Sources publiques consultées

ARCEP : https://www.arcep.fr/mes-demarches-et-services/acteurs-regules/operateurs-telecoms/fiches-pratiques/operateurs-telecoms-affectation-des-numeros-de-telephone.html

Numérotation et demande : https://www.arcep.fr/la-regulation/grands-dossiers-thematiques-transverses/la-numerotation.html

ACPR : https://acpr.banque-france.fr/en/node/26817

Agents PSP : https://acpr.banque-france.fr/fr/professionnels/lacpr-vous-accompagne/parcours-fintech/contenus-pedagogiques/agent-de-psp-et-psp-qui-fait-quoi

AF2M (version applicable au 1er septembre 2026) : https://af2m.org/rd-sva/

Mangopay : https://docs.mangopay.com/guides/payment-methods/banking/bank-wire et https://docs.mangopay.com/guides/payouts

Lemonway : https://www.lemonway.com/tarifs et https://documentation.lemonway.com/docs/supportedpayments

Stripe : https://stripe.com/fr/resources/more/payment-solutions-marketplace-france et https://stripe.com/legal/restricted-businesses

Vérifier de nouveau les conditions tarifaires, la réglementation et les politiques sectorielles avant contractualisation. Un audit AF2M exhaustif et une recette réelle demeurent nécessaires.
