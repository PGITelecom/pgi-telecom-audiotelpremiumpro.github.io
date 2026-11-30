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
