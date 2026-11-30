# Consolidation autonomie télécom — 30 novembre 2026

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
