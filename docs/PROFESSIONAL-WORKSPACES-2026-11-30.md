# Professionnalisation des espaces de pilotage

Branche de préparation uniquement. Ne pas fusionner ni déployer avant autorisation explicite.

## Cockpit
Synthèse de direction ajoutée à la vue existante. Les indicateurs issus des agrégats serveur respectent la période, le marché et la devise. Les données bancaires et les revenus récurrents non établis restent N/D. Les dossiers et la revue d'intelligence sont lus en lecture seule via un endpoint réservé aux rôles administrateur, finance et lecture interne. Les raccourcis utilisent les vues existantes et les indicateurs sélectionnés restent sur l'appareil.

La supervision des trois crons existants (comptabilité, portabilité, rapport quotidien) distingue la programmation des exécutions observées. Les résultats seront enregistrés après un futur déploiement dans le journal d'audit existant, sans nouveau cron ni nouvelle table. Les échecs de journalisation ne relancent pas les travaux et ne changent pas leur résultat. Le journal ne constitue pas une preuve de livraison bancaire ou d'acceptation opérateur.

## Client
La synthèse mensuelle exploite uniquement une période UTC explicitement demandée et cohérente avec les baselines. Les devises restent séparées. Elle présente les appels, les minutes et le net HT rapproché/payable/payé lorsque le membre dispose du droit finance.read. Un rapport informatif imprimable (PDF via le navigateur) et un CSV peuvent être produits. Les factures et relevés officiels existants restent inchangés.

Le calendrier utilise les échéances enregistrées, non les dates supposées. Les notifications réutilisent les signaux visibles par le membre et les conseils reposent sur les volumes observés. L'objectif mensuel est une préférence individuelle synchronisée dans le JSON existant, sans nouvelle table ni nouveau droit, avec conservation des seuils antérieurs. Les données de session et les réponses asynchrones périmées sont isolées. Les projections ne substituent plus la période sélectionnée au mois demandé.

## Limites
Les soldes bancaires et les revenus récurrents ne sont pas inventés. Le rapport est une synthèse, pas une facture. Aucun e-mail, SMS ou push externe supplémentaire. La personnalisation du cockpit est locale ; l'objectif client est synchronisé. La recette visuelle authentifiée sur appareils réels et la disponibilité des sources de production devront être contrôlées avant déploiement. Aucun changement de schéma, aucun accès ou écriture à Neon de production, aucun changement de Vercel, aucune fusion main.
