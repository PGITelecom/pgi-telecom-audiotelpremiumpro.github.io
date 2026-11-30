# Consolidation autonomie télécom : 30 novembre 2026

Périmètre : dépendances télécom et financières associées, pas la plateforme
informatique. La branche est fondée sur main au commit 91bb969b7596507f626a0ee58f51ee09eecd6fed.
Pas de modification de l'interface, pas de nouveau prestataire ou abonnement,
pas de migration Neon, pas d'activation, de signature, de mouvement de fonds,
d'ouverture réseau, de déploiement ou de modification d'une tâche planifiée.

## Réutilisation, sans fusion aveugle

- PR #209 : plan d'autonomie réglementaire et comparaison de devis, intégré à
  la réponse interne existante de préparation opérateur. Les autres contrôles
  d'isolation restent inchangés. PR #208 reste documentaire, non dupliquée.
- PR #190 : modules indépendants de préparation numérotation/lot, réseau,
  comparaison de coûts et capacité, réconciliation CDR, frais d'activation,
  robustesse des décisions, chaîne télécom, reversement direct et adaptateurs
  financiers. Les parcours clients, migrations et autres modifications
  historiques de #190 ne sont pas repris en bloc.
- PR #213 : collecte SFTP, mise en file des CDR natifs, pipeline et fichiers
  modèles d'hôte voix. Les ajouts récents de main dans telephony/README.md
  sont conservés. Aucun service systemd installé ou démarré.
- PR #195 : stratégie multi-opérateurs plus large non fusionnée à l'aveugle.
  Les comparateurs repris ci-dessus servent à la qualification de devis,
  pas à valider un contrat ou un classement de rentabilité réel.

## Correctifs de cette consolidation

- Comparaison de devis : tarifs de cycle de vie des numéros explicitement
  nuls, pas de frais d'activation/désactivation inconnus considérés gratuits,
  pas d'exclusivité ou de minimum imposé ; le comparateur historique exclut également les minima globaux de son classement préférentiel tout en affichant leur coût hypothétique. Les frais communs de mise en place
  éventuels restent distincts et inclus au coût complet pour décision.
- Échéance de routage 2028 à la date civile Europe/Paris ; une preuve expirée
  n'est pas considérée documentée comme valide.
- CDR : distinction entre égalité exacte et tolérance, deux sources vides
  ne prouvent pas la réconciliation. Aucun lot ne prouve la complétude du mois.
- Risque agrégé : données absentes, vides ou incohérentes ne produisent plus
  un état healthy par défaut ; écart financier sans base positive signalé.
- MGIT : contrôle documentaire des traces (version tarifaire, prix, unité,
  annonce audible, période gratuite, première facturation). Une trace déclarée
  cohérente ne constitue pas une preuve indépendante ni une autorisation.
  Le MGIT réel relève d'une recette avec l'opérateur, pas d'un simple IVR.
- Tous les nouveaux contrôles sont internes, bornés et sans effet financier
  ou réseau. Le seuil de décision historique codé en dur dans un module repris a été retiré de la version courante. L'objectif de marge est optionnel, fourni hors dépôt ; son absence donne un résultat indéterminé, jamais une conformité présumée. L'historique Git antérieur n'est pas réécrit.

## Traçabilité des dix fonctions

| Fonction | Composant | État |
| --- | --- | --- |
| Carrier manager | direct-sva-independence / wholesale-comparison | comparaison documentaire |
| Smart routing | network-core, voice-edge-plan, voice reservations existantes | préparation et simulation |
| Portabilité | portability-automation existant ; preflight et préfixe 2028 | accès et contrat externes nécessaires |
| Number manager | arcep-block-planner / bulk-provisioning-plan | aucune attribution réelle |
| Fraud/risk | risk-engine existant renforcé | analyse agrégée, pas de blocage automatique |
| Billing | financial-cycle-prelaunch / provider-ports | préparation, pas de transfert |
| Reconciliation | CDR natifs / SFTP / reconciliation | pipeline à raccorder, sources à authentifier |
| Voice | FreeSWITCH / Kamailio / Coturn / gateway existants et bundle | hôte, SIP, recette à obtenir |
| IVR | voice-studio-domain existant / MGIT evidence | annonce contractuelle à valider |
| Compliance | telecom-chain-preflight / direct-sva-production-readiness | revue indépendante obligatoire |

## Conditions externes non substituables au logiciel

L'identité opérateur, les ressources ARCEP, l'accès APNF/RSVA et les obligations
AF2M doivent être qualifiés selon le rôle réel. Interconnexion, collecte et
tarification nécessitent un opérateur contractuellement habilité et une recette
réseau. Le schéma de versement direct aux éditeurs avec rémunération distincte
doit être validé par les intervenants compétents ; aucune exemption PSP ou
qualification fiscale ne découle de ce code. Ne pas traiter des fonds tiers en
l'absence de cadre autorisé. Toute activation est une décision distincte.
Pas de voix en production tant que l'hôte, les certificats, les profils
opérateurs, les appels de recette, les CDR et le rapprochement financier ne
sont pas vérifiés. Les configurations exemple ne sont pas des services actifs.

Sources de référence à revérifier lors de toute mise en service :
- https://www.arcep.fr/mes-demarches-et-services/acteurs-regules/operateurs-telecoms/fiches-pratiques/operateurs-telecoms-affectation-des-numeros-de-telephone.html
- https://af2m.org/rd-sva/
- https://acpr.banque-france.fr/en/node/26817

## Validation

Les tests repris et ajoutés sont inclus dans le glob tests/*.test.mjs existant.
Aucune donnée réelle ni secret dans les jeux d'essai. Ne pas considérer une
création de branche, un commit ou une PR comme un succès de CI, une preuve de
disponibilité ou une autorisation de mise en production. Vérifier les résultats
de Quality & Security, les imports et les conflits avant toute fusion.

## Renforcement complémentaire avant mise en production

L'API interne POST /api/v1/platform/wholesale/autonomy-review utilise le
contrôle de rôle admin et CSRF existant. Le module Control Tower chargé à
la demande exporte reviewTelecomAutonomy(operation,input). Aucune nouvelle
page ni commande visible ; aucune modification du shell initial ni des CSS.
Les opérations sont strictement sélectionnées par une liste fermée :

- carrier_profile, normalize_profile_export, supplier_comparison ;
- margin, invoice_audit, revenue_recovery ;
- carrier_switch, portability_review, number_inventory, number_reuse ;
- capacity, contract_calendar, risk_trend, signaletique, mgit ;
- voice_flow, direct_payout, economic_routing, volume_tiers.

Le service de revue utilise les moteurs existants, sans nouveau SDK ni
connexion réseau. Revenue recovery peut lire les attentes PGI stockées, dans
la fenêtre bornée du rapprochement existant ; les relevés transmis restent à
authentifier. Les opérations purement documentaires ne permettent aucune
mutation. Les montants HT sont des micro-euros entiers ; la rémunération
propre est distincte des fonds éditeurs. Les frais réels, la complétude des
contrats et usages, les relevés et encaissements restent à vérifier.
Le résultat de marge avant impôts n'est pas un bénéfice personnel net.

Les workers de portabilité entrante et sortante ont des barrières durables
avant les POST opérateurs. L'entrée épingle le fournisseur et la connexion ;
la sortie distingue la référence de chaque action de celle d'un RIO ou port
antérieur. En cas d'incertitude, aucun nouveau POST automatique n'est permis.
La levée du blocage exige une réconciliation indépendante avec le fournisseur ;
les cas ambigus historiques ne sont pas déclarés automatiquement résolus.
Les tests utilisent des doubles SQL et HTTP, sans appels opérateurs.
Les dates de réutilisation des numéros sont documentaires, jamais supposées.
Le moteur de risque détecte des écarts de volume sur historique comparable,
sans qualifier une fraude ni bloquer automatiquement une ligne.

Les trois images Docker de l'application incluent uniquement les modules
purs télécom nécessaires au serveur. Aucune installation d'un hôte voix.
Les tests de régression sont inclus dans la CI et les vérifications de release.
Le contrôle du pied de page mobile vérifie les vraies déclarations CSS plutôt
qu'un ancien commentaire ; le CSS reste inchangé. Le seuil de poids du shell
n'a pas été augmenté.

Restent hors de cette release préparatoire : contrats et accès opérateurs
réels, authentification des relevés et taux, collecte des flux de facturation,
preuves bancaires, raccordement SIP/WebRTC/MGIT, arbitrage réglementaire,
automatisation des réclamations et planification des contrôles périodiques.
La nouvelle API n'effectue ni activation, ni bascule, ni envoi de réclamation.
La mise en production du logiciel et le lancement commercial sont deux
décisions distinctes. Ne jamais lever un verrou sur la seule foi d'un test CI.

## Benchmark public et perfectionnement de la qualité de service

Sources consultées le 30 novembre 2026 :
- https://guide.axialys.com/guide/descriptifs-statistiques-statiques-appels/
- https://guide.axialys.com/guide/gestion-des-alertes/
- https://www.dialotel.fr/fonctionnalites/
- https://www.agoratel.fr/services/hebergement-de-service-audiotel/infos.html
- https://mayatelecom.fr/?page_id=201
- https://www.ikacom.fr/numeros-audiotel

Le benchmark porte uniquement sur les fonctionnalités décrites publiquement.
Il ne constitue ni une recette des logiciels concurrents ni une preuve de
supériorité. Trois nouvelles opérations de revue complètent les 19 existantes :
service_performance, settlement_calendar et carrier_quality_cost.

- Performance : périodes UTC bornées et tranches disjointes de 15/30/60 min,
  dénominateurs pondérés, appels décrochés, abandonnés et échoués séparés,
  temps d'attente et couverture d'observation, alertes et créneaux prioritaires.
  Les seuils sont fournis explicitement. Les périodes incomplètes ou sans
  trafic ne certifient pas un SLA. Le workload équivalent est un plancher
  moyen par tranche, non un pic de simultanéité ni un engagement de capacité.
- Reversements : échéances contractuelles fournies, fonds éditeurs isolés
  de la rémunération PGI, soldes rapportés, litiges et encaissements inconnus
  distingués. Aucun montant ne constitue une créance ou un paiement vérifié.
- Comparaison opérateurs : mêmes périmètre et période, volume minimal,
  couverture déclarée et seuils de qualité explicites. Le front de Pareto
  compare coûts et qualité sans imposer l'opérateur le moins cher. Aucun
  changement de route automatique, aucun contrat ou reversement exécuté.

Ces contrôles déterministes réutilisent l'API admin/CSRF existante, sans
nouvel écran, migration, dépendance, appel opérateur ni abonnement. Ils
attendent des agrégats et pièces contractuelles réels, ne se déclenchent
pas périodiquement et ne publient aucun résultat aux clients. Ne jamais
déduire une meilleure qualité réelle ou un gain garanti des tests synthétiques.

## Automatisation complémentaire de la protection du revenu

Le moteur daily-revenue-assurance.mjs est intégré au bilan de secours déjà
programmé dans le code (20 h Paris, fallback 21 h). Aucun nouveau cron,
destinataire, courriel ou changement de clé d'idempotence. La tâche ChatGPT
distincte n'est pas modifiée.

Le périmètre est une fenêtre glissante de 24 h UTC finissant à 20 h Paris.
Le fallback garde exactement la même fenêtre. Le moteur de calcul des
appels existant fournit un agrégat complet des enregistrements bornés,
indépendant des 100 groupes affichés. Les contributions négatives brutes
sont séparées des contributions positives ; les appels avec allocations
absentes ou multiples et les autres appels non évaluables sont distingués.
Les montants PostgreSQL numeric(.,6) sont additionnés en BigInt exact.
Aucune extrapolation des appels non évaluables, aucune confusion avec
les fonds éditeurs ou les encaissements bancaires.

Une lecture maximale de 10 001 appels détecte un dépassement ; une seule
tentative de secours partitionne en quatre fenêtres disjointes de six
heures. Cinq lectures au maximum. Un échec ou une incohérence d'une
sous-fenêtre invalide le total, sans empêcher le reste du bilan d'être
construit. Les autres compteurs absents du bilan sont N/D, pas zéro.
Les contrôles utilisent les données PGI enregistrées et n'établissent ni
un bénéfice net, ni la complétude externe. Les coûts à zéro inscrits par
défaut peuvent nécessiter une validation distincte. Aucune action sur
un tarif, un compte, un paiement ou un opérateur n'est autorisée.

Ce contrôle ne sera exécuté réellement qu'après mise en production
validée et avec le bilan de secours déjà activé. Les autres 22 opérations
de revue restent disponibles à la demande ; leur alimentation automatique
en données contractuelles et relevés opérateurs dépend des raccordements
et formats authentifiés. La garantie absolue de zéro erreur n'est pas
possible ; les erreurs connues sont testées et les états ambigus bloqués.

## Fiabilité complémentaire des automatismes

Les trois boucles existantes outbox, alertes et files de travail ne se
chevauchent plus dans un même processus. Les verrous distribués et les
protections durables des opérations externes restent indispensables ;
aucune garantie d'exécution exactement une fois entre plusieurs hôtes.
Aucun timer, cron ni abonnement supplémentaire.

Le scanner voix conserve ses seuils de détection. La clôture automatique
exige un échantillon suffisant du dernier créneau horaire achevé, commencé
après la dernière détection, avec un résultat revenu sous le seuil
d'incident. Une absence de données ou un faible trafic ne clôture plus
un incident par simple expiration. La clôture compare atomiquement la
version observée, avec la précision PostgreSQL du timestamp, avant de
publier l'événement. Cette preuve reste une observation interne, pas
une recette indépendante du réseau. Les incidents à faible trafic peuvent
nécessiter une vérification manuelle ; ils restent ouverts par prudence.

Les objectifs de service inconnus, invalides ou incohérents ne sont plus
considérés atteints. Le score reste conservateur et le détail distingue
les mesures absentes des mesures hors seuil. Les valeurs inconnues
ne déclenchent pas de changement tarifaire ou de routage. La collecte
et les contrôles ne doivent pas être confondus avec une garantie absolue
d'absence d'erreurs. Les tests de régression sont inclus dans la CI.
Aucun changement des pages, des styles, du schéma de base ou de la
configuration de production.

## Pilotage économique coordonné

Le module intelligence-engine.mjs produit un plan d'action hiérarchisé
à partir des trois snapshots déjà collectés par le bilan de secours :
contribution des appels, exceptions de règlement/contrat, routes opérateurs.
Aucune lecture supplémentaire de la base ni nouveau cron. Les erreurs
de cette section ne bloquent pas le bilan existant. Les identifiants
déterministes et le journal de couverture sont retournés dans le résultat ;
ils sont complétés par la persistance décrite ci-dessous.
Les montants des différentes catégories de risque ne sont jamais additionnés,
car les périmètres peuvent se recouper.

Trois nouvelles revues authentifiées :
- contribution_forecast : scénario bas/central/haut calculé sur 28 jours
  consécutifs de données comparables et déclarées complètes ; pas une
  prévision garantie de chiffre d'affaires ou de bénéfice net.
- customer_economics : contribution, recette propre par numéro-jour actif,
  valeur illustrative à partir d'une durée observée et d'un coût
  d'acquisition fournis ; baisse de trafic = signal à examiner, pas
  probabilité de départ. Aucune substitution des valeurs manquantes.
- recovery_case : dossier de rapprochement reproductible avec écarts
  bruts, référence de relevé et liste des pièces à vérifier. Aucun envoi,
  créance certifiée ou recouvrement automatique.

Ces trois revues sont disponibles à la demande ; leur alimentation
automatique exige une collecte fiable des coûts, historiques, acquisitions,
relevés et contrats. Les connexions réelles des opérateurs restent à implémenter après qualification des données.
Aucun écran, abonnement, migration de production, changement de tarif,
envoi de réclamation ni activation réseau. Les tests de régression sont
intégrés aux contrôles de release.

Le journal interne utilise désormais audit_log, avec verrou transactionnel
non bloquant par date et déduplication par empreinte de revue. Un résultat
modifié peut être enregistré séparément. Seuls les codes, références,
priorités et états de couverture sont persistés. Aucun montant détaillé
ou identifiant client. En cas d'échec ou de concurrence, le bilan
indique que la persistance n'est pas confirmée. Aucune migration nécessaire.
La persistance est limitée au bilan existant après déploiement ; elle ne
constitue pas encore un journal exhaustif de tous les workflows.
