# Distribution SVA : contrôle interne avant contact et mise en service

Guide de travail non contractuel. Aucun secret, tarif privé, identifiant de compte, prospect ou constat détaillé de sécurité de production ne doit figurer dans le dépôt public. Les constats réels et justificatifs sont conservés dans le journal privé de direction.

## 1. Sécurité et continuité

Le code existant prévoit des contrôles d'accès applicatifs, un prototype RLS isolé, des scripts de sauvegarde et de restauration ainsi que des procédures de réponse aux incidents. Il ne faut pas les remplacer ni appliquer le prototype directement à la production.

Le script database/security/direct-sva-readonly-inventory.sql fournit un inventaire SQL en transaction READ ONLY avec délai de requête borné. Il ne lit aucune ligne client, ne crée aucune permission, ne modifie aucun schéma. Les droits visibles ne prouvent pas les droits effectifs de tous les rôles; compléter par un audit des héritages, BYPASSRLS, fonctions SECURITY DEFINER et identités techniques dans un environnement isolé.

Critères de recette avant ouverture :

1. Cartographier les accès client, administrateur, opérateur, finance et workers. Vérifier chaque route, y compris les exports et objets référencés indirectement.
2. Tester les refus d'accès entre deux tenants fictifs, les rôles minimaux, les sessions expirées et les actions sensibles. Ne jamais utiliser un dossier réel comme fixture.
3. Revoir la politique RLS existante avec un rôle non privilégié et des contextes de transaction correctement initialisés. Les politiques doivent couvrir SELECT et les opérations effectivement autorisées; vérifier les workers, le support, les migrations et le reporting. Aucun changement de production sans revue ni plan de retour arrière.
4. Vérifier secrets, rotation, absence dans Git et logs, MFA, séparation des comptes, protections contre injections et contrôles de dépendances.
5. Pour la reprise, fixer RPO et RTO selon les obligations et le coût accepté. Identifier la fenêtre de restauration réellement souscrite, vérifier l'existence de sauvegardes chiffrées et indépendantes, leur rétention et l'accès de secours.
6. Exécuter un exercice de restauration uniquement sur une cible isolée, approuvée et dotée de credentials distincts. Vérifier schéma, intégrité, comptages et parcours critiques; mesurer perte de données et temps de reprise; documenter échec et correctif. Aucune restauration sur la base de production, aucun changement de rétention payant sans autorisation.
7. Réutiliser les procédures d'incident et les rapports quotidiens existants. Documenter une alerte, son responsable, son délai, son historique de résolution; ne pas relancer indéfiniment une opération ni exécuter des actions externes non autorisées.

## 2. Contrôle documentaire et surveillance des dépenses

Le module direct-sva-internal-assurance.mjs ajoute dix contrôles internes : isolation tenant, privilèges SQL, restauration, secrets, incidents, dépendances, RGPD, conformité AF2M par service, contrats partenaires, flux PSP. Une preuve datée peut être manquante, partielle, échouée, périmée ou documentée. Un document référencé n'est pas une preuve authentifiée par le logiciel.

Dans le fichier JSON privé du rapport de direction, ajouter internal_assurance : business_unit=direct_sva, as_of (même date que le rapport), policy {max_evidence_age_days,warn_usage_bps,critical_usage_bps}, evidence (objets par clé), metrics (tableau), partners (tableau), metrics_complete_claimed. Chaque preuve inclut reference, result (pass/fail/partial), reviewer (internal/independent), checked_on et éventuellement valid_until. Les seuils de fraîcheur et de consommation sont des paramètres internes, pas des exigences légales universelles.

Les métriques comprennent key, reference, scope_reference, unit, observed_on, used, limit. Entiers dans la même unité et le même périmètre : par exemple centimes USD pour budget USD, nombre de messages pour quotas. Une limite ou une valeur inconnue est null, jamais zéro. Un coût d'équipe ne constitue pas un coût exclusif du projet. Les périodes de facturation, taxes, remises, devises et coûts effectifs versus facturés sont à distinguer. N'engager aucune dépense ni changement de forfait.

Le moteur génère des priorités de revue, pas une exécution autonome. Les données réelles restent dans un fichier privé ou un registre d'accès contrôlé. Alimenter par lectures autorisées ou exports officiels; ne jamais placer les exports dans ce dépôt.

## 3. Fournisseurs et prospection

Les fiches de suivi utilisent des références internes sans données personnelles : key, reference, status (awaiting_reply/reply_received/scheduled/closed/do_not_contact/not_contacted), last_contact_on, review_on, mailbox_checked_on. Une relance à préparer nécessite un statut d'attente, une échéance atteinte et un contrôle de boîte effectué le jour même. Un fournisseur ayant répondu, une réponse programmée ou un contact exclu ne déclenche pas de relance. La préparation ne vaut jamais envoi.

Pour les prospects existants, réutiliser le classeur de suivi et HubSpot. Dédoublonner par entité et adresse vérifiées, distinguer éditeur/titulaire/opérateur, service SVA et portabilité; enregistrer la source et sa date, l'opposition éventuelle, l'adéquation professionnelle et le statut réel. Un contact n'est pas une entreprise qualifiée ni un client. Vérifier le cadre de prospection B2B, l'information et le droit d'opposition; ne pas exporter de données vers Git. Aucun contact externe ne doit partir de ce module.

## 4. Revue du site et de la conformité

Le registre existant SVA-COMPLIANCE et les CGU, CGV, politique de confidentialité et page de portabilité constituent les sources de départ. Le code comporte des dispositions sur fraude, accès, réclamations non surtaxées, rétractation, conservation, données et éligibilité au portage. La présence d'un texte ne prouve pas sa mise en œuvre ni la conformité juridique complète.

Établir la matrice service par service : identité et établissement de l'éditeur, contenu et catégories autorisées, prix TTC et signalétique, MGIT avant facturation, annuaire inversé, obligations de durée/plafonds applicables, réclamation et médiation le cas échéant, fraude et mesures de suspension, traitement des données, portabilité et restitution. Associer une clause précise du référentiel en vigueur, une preuve datée, un responsable et le résultat d'une vérification réelle. Aucun statut validé sans preuve. La mise en service réelle exige les validations externes et l'ordre explicite de la direction.

Sources de référence à vérifier à chaque ouverture :
https://af2m.org/rd-sva/
https://www.arcep.fr/mes-demarches-et-services/acteurs-regules/operateurs-telecoms/fiches-pratiques/operateurs-telecoms-affectation-des-numeros-de-telephone.html
https://www.cnil.fr/fr/guide-de-la-securite-des-donnees-personnelles
https://www.cnil.fr/fr/securite-tracer-les-operations
https://www.cnil.fr/fr/securite-sauvegarder

## 5. Exécution du rapport

Utiliser la commande existante scripts/direct-sva-launch-review.mjs pour JSON et scripts/direct-sva-launch-dashboard.mjs pour HTML. Les nouvelles rubriques de contrôle sont facultatives, mais leur absence est indiquée. Les rapports ne sont ni des autorisations, ni une surveillance continue installée, ni une certification de sécurité. La connexion à une source live, une tâche planifiée, la fusion et le déploiement nécessitent une décision distincte.

## 6. Recette isolée après restauration et aperçu dans le cockpit

Le workflow Quality & Security restaure déjà une sauvegarde synthétique dans pgi_restore_test. La nouvelle étape utilise database/security/direct-sva-restored-ci-acceptance.sql, exclusivement sous session pgi_test dans cette base et avec le marqueur d'autorisation d'essai. Elle vérifie les verrous de préparation, insère deux tenants fictifs, éprouve les politiques SELECT sur les trois tables réelles de comptes, dossiers et numéros, vérifie le refus d'accès aux écritures financières et le refus de modification, puis annule la transaction. Cette recette ne valide pas les rôles effectifs de Neon, ne déploie pas de politique RLS et ne restaure aucune donnée réelle. Le diagnostic d'accès distingue désormais les compteurs inconnus des zéros observés, et requiert la présence de politiques en plus des drapeaux RLS. Leur efficacité réelle reste non attestée.

L'onglet Sécurité des accès du cockpit Distribution comporte un aperçu local du JSON produit par le rapport de direction. Il présente des agrégats, ne publie pas les documents, ne charge pas de HTML externe, ne conserve rien dans le stockage du navigateur et n'effectue aucun transfert réseau. Il faut choisir manuellement un fichier privé; aucune alimentation automatique ni authentification de la preuve ne sont revendiquées. L'aperçu disparaît en quittant la vue. La branche ne doit pas être publiée sans revue et décision explicite.
