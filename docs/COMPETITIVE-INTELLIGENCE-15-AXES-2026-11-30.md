# Programme compétitif Audiotel Premium Pro : 15 axes

Branche dérivée de telecom/consolidation-autonomie-20261130, sans fusion ni
déploiement. Aucun nouvel abonnement, SDK, schéma SQL, cron, route publique
ou écran. Le programme réutilise le POST administratif existant
/api/v1/platform/wholesale/autonomy-review (rôle admin et CSRF existants),
avec l'opération competitive_program. Le module Control Tower existant
peut invoquer reviewTelecomAutonomy("competitive_program", input).

## Contrat et responsabilités

Entrée : business_unit = audiotel_platform, currency = EUR, as_of (date
civile YYYY-MM-DD de référence), sections (objet aux quinze clés ci-dessous).
Les sections sont facultatives : une section absente est not_supplied,
jamais un succès. Les montants des nouveaux calculs sont des micro-euros
entiers EUR HT, sauf trésorerie (solde/flux de liquidités propres).
Les moteurs historiques conservent leurs formats. Les seuils privés sont
fournis à l'exécution, pas inscrits dans ce dépôt public. Les références
doivent être des identifiants opaques, sans données personnelles ou secrets.
Les données sont déclaratives, jamais authentifiées par cette API.

| Axe | Clé | Fonction disponible | Limite avant activation |
| --- | --- | --- | --- |
| Profit Maximizer | profit | Moteur existant de marge, groupes opérateur/client/numéro/palier ; pas de somme de groupes superposés | Coûts et volumes réels complets |
| Cash Flow Intelligence | cash | Scénarios de liquidité 30/60/90 jours et minimum quotidien ; stress excluant les entrées hypothétiques | Soldes et échéances bancaires authentifiés, risque intra-journalier non couvert |
| Dispute Manager | disputes | Dossier de rapprochement reproductible existant | Validation des pièces et envoi autorisé |
| Retention | retention | Économie client, signal de baisse de trafic existant | Historique comparable ; aucune probabilité de churn inventée |
| Smart Sales | sales | Classement de scénarios de contribution après coûts/acquisition | Flux HubSpot qualifié ; pas de prédiction de conversion ni de prospection automatique |
| Competitive Offer | offer | Filtre contractuel documentaire et plancher privé de contribution | Devis et autorisation commerciale, aucun tarif modifié |
| Self-Healing | healing | Barrières incident, secours, appels actifs, portabilité, runbook, retour arrière | Recette réseau et procédure indépendante ; aucune bascule effectuée |
| Predictive Network | network | Utilisation observée et pic de scénario comparés à la capacité | Série temporelle et modèle de prévision validés ; scénario fourni, non produit par le moteur |
| Fraud | fraud | Moteur existant de comparaison de volumes | CDR qualifiés ; aucun blocage ou accusation automatique |
| Disaster Recovery | recovery | Fraîcheur des sauvegardes/exercices, RPO et RTO mesurés | Preuve de restauration et sauvegarde réelle ; aucun nouvel exercice lancé |
| Operator Connector | connector | Validation du profil SIP/CDR/règlements déjà existante | Contrat, credentials hors dépôt, recette et adaptateurs réels |
| Customer BI | customer | Taux de réponse, abandon, échec et recommandations | Données disjointes complètes, validation tenant avant publication |
| Support | support | Triage par catégorie, identité et périmètre, réponse publique seulement en projet | Aucun envoi, accès au dossier ou clôture automatique |
| Regulatory | regulatory | Couverture, fraîcheur et changements déclarés ARCEP/AF2M/DGCCRF/CNIL/ACPR | Collecte officielle et qualification juridique, pas de surveillance réseau live |
| Competition | competition | Comparaison documentaire de devis à périmètre et âge comparables | Collecte publique autorisée et périmètre indépendant ; aucune preuve de supériorité |

Le résultat contient les 15 états et les actions de revue. Les fonctions
ne modifient jamais tarifs, comptes, contrats, routage, communications
ou paiements. Les signaux ne sont ni des autorisations, ni des garanties de
performance. Toute action externe est distincte.

## Automatisation sans nouveau planificateur

Le bilan de secours déjà existant présente les priorités de tickets
critiques, premières réponses et résolutions en retard, et le ratio
appels connectés / appels enregistrés. Aucun accès supplémentaire à la
base, aucun changement des clés de déduplication, destinataires ou horaires.
Les données absentes ne sont pas assimilées à zéro. Cette section reste
isolée et ne doit pas bloquer le bilan. Les revues documentaires à la
demande ne sont pas des traitements automatiques récurrents.

## Validation et intégration

tests/competitive-intelligence.test.mjs couvre les quinze axes, les
données manquantes, les entrées adverses, le rapport et la délégation réelle
à l'API interne. Tests inclus dans npm test, check:backend et verify:vercel.
Les 15 scénarios unitaires purs ont été exécutés sur le code relu depuis
GitHub dans un moteur JavaScript isolé, sans réseau ni base ; le scénario
d'intégration utilise Node et les moteurs réels en CI. Ne jamais confondre
les tests synthétiques avec la recette commerciale et réseau.
La branche principale, la production, les données Neon et les tâches
planifiées ne sont pas modifiées. La configuration Vercel existante
désactive les déploiements des branches hors main. Une PR de validation
reste non fusionnée jusqu'à décision explicite.

## Étapes restant à réaliser

- Alimenter les revues avec les formats contractuels, historiques et coûts
  complets, en réutilisant les connecteurs existants.
- Pour chaque action externe : authentifier la source, définir les
  autorisations, prévoir déduplication durable et rapprochement, valider
  en recette, mesurer les erreurs et prévoir le retour arrière.
- Mesurer la qualité, les gains réels et les coûts, sans promettre
  l'absence absolue de panne ou un résultat financier garanti.


## Autonomie automatique ajoutée le 30 novembre 2026

Le rapport de secours déjà planifié appelle automatiquement le module
autonomous-competitive-operations.mjs après les collectes existantes.
Aucun nouveau cron, aucune tâche ChatGPT modifiée. Les quinze axes sont
classés à chaque exécution ; huit disposent de contrôles internes
automatiques, complets uniquement pour le contrôle documentaire visé ou
partiels selon la disponibilité des sources :

- profit et litiges : réutilisation des instantanés existants de contribution
  et d'échéances, sans prétendre vérifier une créance ou un bénéfice net ;
- fidélisation : deux périodes de sept jours UTC de trafic connecté enregistré
  précédant le dernier jour, agrégats anonymes, candidats à la revue uniquement ;
- risque : comparaison du dernier jour aux 14 jours précédents, signal
  de volume inhabituel si la base est suffisante, jamais une fraude confirmée ;
- rétablissement et connecteurs : routes enregistrées et disponibilité
  documentaire d'un secours, sans exécuter de bascule ;
- support et performance : compteurs de la plateforme existants, sans les
  assimiler à des données client individuelles ou à un SLA.

Une lecture supplémentaire, bornée à 10 001 appels, permet la comparaison
sur 15 jours. Au-delà de 10 000 appels, ou en cas de divergence avec le
périmètre du bilan financier, l'historique est déclaré indisponible.
Le résultat ne contient aucun identifiant client. Le découpage utilise
des durées UTC fixes et le cutoff du bilan de 20 h, y compris au fallback.
Aucune donnée absente n'est transformée en preuve de bon fonctionnement.

Les sept autres axes (cash, sales, offer, network, recovery, regulatory,
competition) sont suivis automatiquement pour leur manque de sources
qualifiées, mais ne font pas encore l'objet d'une collecte automatique.
Ils restent bloqués tant que leurs adaptateurs et sources authentifiées
ne sont pas raccordés ; le programme de revue documentaire existant
reste utilisable à la demande. Les alertes et états des quinze axes
rejoignent le journal audit_log existant et sa déduplication transactionnelle,
sans nouvelle table. En cas d'échec, la section est isolée du rapport existant.

Six scénarios unitaires du module ont été exécutés sur le code relu depuis
GitHub dans un moteur JavaScript isolé, avec simulation SQL et SHA-256 ;
la CI Node vérifie les vrais imports et le moteur de hachage. Les nouveaux
tests sont inclus dans la suite générale et la vérification de release.
Aucune exécution sur Neon ni validation de performance en production.
Le programme deviendra actif au prochain cycle du bilan existant après
un déploiement autorisé, à condition que ce bilan soit configuré et actif.
Les paiements, changements de tarifs, communications externes et
changements réseau ne sont jamais auto-autorisés par ce module.


## Renforcement de fiabilité et d'exploitation (suite)

Cette section remplace les anciennes limites du contrôle historique et
les indications de sources non raccordées ci-dessus.

1. Historique : une requête SQL cohérente sur 15 segments UTC de 24 h
   permet jusqu'à 150 000 appels, avec relecture intégrale en 60 segments
   de 6 h (plafond théorique 600 000 appels) en cas de dépassement.
   Chaque segment demeure borné à 10 001 lignes pour détecter les troncatures.
   Le délai serveur est de 3,5 s par requête et une seule reprise transitoire
   est autorisée. Un dépassement final, un timeout ou une divergence avec
   le bilan financier rend l'observation indisponible, jamais partiellement
   valide. Le bilan financier conserve ses propres limites, dont dépend le
   rapprochement du dernier jour. Aucune capacité réelle garantie.
2. Sources complémentaires : les sept axes supplémentaires peuvent désormais
   recevoir une observation partielle, à partir des échéances et contrats
   enregistrés (trésorerie et offres), du compte de dossiers HubSpot dans le
   pipeline et sous le propriétaire déjà configurés (commercial), des CDR/MOS
   (réseau), des exercices de restauration enregistrés dans la table existante
   disaster_recovery_drills, et de sept pages publiques fixes (veille).
   ARCEP, AF2M, DGCCRF, CNIL, ACPR, tarifs Dialotel et guide Axialys sont lus
   sans cookie applicatif ni identifiant client. Maximum 2 Mo et 2,5 s par
   page, redirections refusées, aucun contenu brut conservé. Une différence
   d'empreinte HTML peut provenir d'un changement technique, et n'est pas
   une interprétation juridique ou une comparaison tarifaire validée.
   Les lectures externes sont activées par défaut en mode production lors
   du bilan existant, désactivées en mode simulateur, avec désactivation
   possible par PGI_AUTONOMY_EXTERNAL_READS_ENABLED=false. Le CRM utilise
   le token déjà configuré ; pas de nouveau secret dans le dépôt.
3. PostgreSQL : test ajouté à l'étape d'intégration existante, sur le
   schéma migré et un jeu isolé de 12 336 appels connectés EUR.
   Les appels internes, autres devises, échecs et bornes exclues sont
   contrôlés. Les tables temporaires disparaissent en fin de transaction.
   Aucun test exécuté sur la base de production.
4. Reprise : retry borné pour les erreurs SQL transitoires, isolation des
   collectes optionnelles, nouvelle tentative au cycle existant suivant.
   Le journal historique est lu avec timeout et sans écriture sur les
   sources. Le cron, le destinataire, la clé Resend et le calendrier
   existants restent inchangés. L'idempotence d'envoi et la disponibilité
   effective des sources restent à vérifier en production.
5. Mesure : stockage minimal d'un agrégat quotidien de contribution
   enregistrée, uniquement si tous les appels du périmètre sont évaluables,
   y compris les journées déficitaires, et d'empreintes publiques dans le
   journal interne existant. Comparaison exacte en micro-euros avec le
   précédent cutoff distant de 24 h ; absence d'historique ou changement
   de cutoff = N/D. Comptage des signaux persistants et non réobservés
   seulement pour des sources de même état de couverture. Aucun gain
   causal ou résolution certifiée. Seuil robuste de volume (médiane et
   écart absolu médian) recalculé sur la fenêtre, en confirmation séparée
   de l'alerte historique, sans supprimer celle-ci.

Les quinze axes ont une voie d'observation automatique mais les sources
peuvent rester indisponibles. L'accès bancaire aux fonds propres, les
coûts complets et conditions réelles, les mesures de capacité, les preuves
indépendantes de sauvegarde et la validation juridique restent nécessaires.
Les lectures de CRM et de pages publiques sont préparées dans le code ;
elles ne constituent pas une recette des accès réels. Aucun changement de
tarif, paiement, bascule, démarchage ni action externe n'est autorisé.
Aucun déploiement, nouvelle table, nouvel abonnement ni nouvelle tâche.
La validation CI de ce renforcement doit être confirmée sur le commit final.
