# Exploitation client, portabilité et transparence financière
30 novembre 2026.

- Vercel exécute en mode API ; le worker permanent est désactivé. Ajout
  d'un cron indépendant à la minute 15 de chaque heure, authentifié par
  la clé cron existante. Les horaires existants ne sont pas modifiés.
- Reprise des files entrante/sortante et des contrôles existants, sans
  nouvel adaptateur, sans activation manuelle de connexion ni modification
  des contrats. Bail distribué, un dossier réclamé à la fois, au maximum
  six dossiers par cycle et arrêt des nouvelles prises après 20 secondes.
  Le timeout opérateur existant peut prolonger un cycle ; les requêtes
  externes ne sont pas forcées à s'interrompre au milieu d'un POST.
  Les verrous anti-double soumission existants restent applicables.
  Les échecs restent traités par le mécanisme de reprise de la file.
  Aucune promesse de délai externe ; cadence effective dépend de Vercel.
- Maintien de la priorité administrative déjà payée et vérifiée par le
  prestataire, sans changement tarifaire. Les commandes déjà en cours
  conservent leurs verrous et leur priorité.
- Bilan quotidien : dossiers ouverts/bloqués, dates dépassées, délai moyen
  des portages terminés, files échues et anomalies, connexions déclarées
  disponibles, comptes en attente et KYC. Absence de données = N/D.
- Espace client : instructions selon le blocage, dernière synchronisation,
  date souhaitée distincte de la date enregistrée, prochaines démarches
  d'ouverture. Aucune affirmation d'activation sans validation.
- Reversements : montant net HT du relevé, retenue séparée, échéance,
  référence, date de paiement enregistrée ; distinction estimé/rapproché/
  payable/payé. Graphique limité à une devise, export ne substituant pas
  zéro aux montants manquants. Les droits finance existants sont conservés.
  Historique visible selon les 24 relevés déjà chargés par le portail.
- Aucun changement de schéma, aucun paiement forcé, aucune nouvelle
  souscription. La qualité et la vitesse des opérations réelles dépendent
  des opérateurs et des dossiers éligibles. Au contrôle initial de Neon :
  aucun dossier de portabilité ouvert, aucune API opérateur déclarée prête,
  deux comptes externes en attente. Aucun chiffre commercial inventé.
- Validation : tests de file et de guidage, test PostgreSQL isolé,
  vérification de release ; contrôler CI puis déploiement et santé.
