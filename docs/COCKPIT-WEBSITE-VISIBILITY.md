# Audience et visibilité du cockpit Audiotel

Cette vue de direction affiche quatre relevés externes distincts dans des panneaux dépliants : GA4, robots vérifiés par Vercel, Search Console et consommation Vercel. Les données sont agrégées, sans identifiant de visiteur, requête privée, secret ni donnée client. Les périodes des fournisseurs sont indépendantes du filtre télécom. Les données manquantes ne deviennent pas des zéros ; après 26 h, le relevé reste lisible mais est marqué à actualiser. Aucun nouveau script de suivi public, appel à un service facturable, nouveau jeton ou modification de compte n'est introduit.

## Journal de relevés

L'action `platform.visibility.snapshot` dans `audit_log` est réservée au type `website_visibility`, avec `entity_id` parmi `ga4`, `gsc`, `robots`, `vercel`. `details` contient `schema_version: pgi-cockpit-visibility/1`, `domain`, `source`, `source_id`, `observed_at` ISO UTC et `data` conformément à `normalizeVisibilityObservation`. Les sources sont celles du projet Audiotel exclusivement. Aucun enregistrement sur une lecture échouée ; ne pas écraser ou falsifier un relevé ancien. Chaque source se lit indépendamment. Les écritures sont un journal borné des observations agrégées et ne modifient aucune donnée opérationnelle. La collecte est extérieure à la lecture du cockpit; le bouton d'actualisation recharge les derniers relevés enregistrés. La tâche de suivi existante peut déposer les données après nouveau contrôle effectif sans ajouter de tâche ni d'abonnement. L'authentification existante de la plateforme protège l'API; aucune donnée ne figure dans les fichiers statiques publics.

## Requêtes de recherche Google

Le relevé GSC ajoute `query_total` (nombre de lignes annoncées par Google) et `queries` (maximum 100 objets `{query,clicks,impressions}`, même période et propriété que les totaux). Les recherches visibles sont triées par clics puis impressions. Les expressions contenant des données personnelles sont exclues avant stockage. Une liste absente est distincte d'une liste vide ; ne jamais déduire les requêtes anonymisées des totaux. Conserver le relevé précédent si le tableau des requêtes n'a pas été vérifié.

## Horaires de passage des robots

Les relevés robots peuvent inclure `bucket_minutes:5` et `passages` : créneaux UTC réels de cinq minutes, nom du robot vérifié et nombre de requêtes. Les créneaux sont complets et réconciliés avec les totaux de chaque robot ; aucun horaire individuel inféré. Le cockpit affiche le dernier créneau et permet de déplier l'historique en heure de Paris. Les relevés anciens ou agrégés seuls restent compatibles, sans heure inventée.
