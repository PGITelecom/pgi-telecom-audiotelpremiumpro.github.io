# Audiotel Premium Pro: livraison publique et garde de publication

## Périmètre du 1 janvier 2027

Le cache CDN Vercel est limité aux pages éditoriales identiques pour tous, déjà présentes dans la liste d'autorisation du serveur. TTL Vercel 300 s avec revalidation 30 s; la politique navigateur et intermédiaire existante demeure inchangée. Compression Brotli/gzip négociée de ces HTML entre 1 et 256 Kio, validateur faible commun aux représentations, réponse conditionnelle 304 et HEAD cohérentes. Aucun cache ajouté aux API, formulaires, sessions, accueil à visibilité dynamique, Stripe, webhook ou données client. Les ressources Distribution restent soumises au contrôle de publication et ne sont plus stockées dans un cache partagé, même si une URL comporte une version.

Quatre photos WebP Distribution ont été réencodées sans changement de dimensions ni cadrage: 722686 à 529324 octets (-26,8 %), PSNR par rapport aux fichiers précédents de 38,99 à 40,42 dB. Les fichiers sources sont conservés dans le commit précédent. Ni modification des textes, ni publication de Distribution, ni service externe de transformation d'image. Les images actuelles de la page d'accueil Audiotel sont déjà légères et conservées.

## Contrôle avant mise en production

`npm run verify:vercel` exige `tests/vercel-public-delivery.test.mjs` avant les contrôles historiques; le stage verify de `Dockerfile.vercel` l'exécute avant de créer l'image de production. Une régression de compression, confidentialité, statut de publication ou budget des images fait échouer la construction. Le test utilise uniquement un serveur local fictif sans secret, base, paiement ou service externe. Les anciens tests, workflows, tâches et déploiement Git restent inchangés. Pour revenir en arrière, restaurer le dernier déploiement READY connu compatible, sans effacer des données ni lancer un paiement.

## Pare-feu Vercel

Règle projet `PGI - Surveillance des soumissions publiques`: méthode POST uniquement, chemin exact `^/api/v1/public/(contact|hubspot/lead|vercel-sva-diagnostic)$`, action Log uniquement, pas de capture explicite des en-têtes. Aucun refus, challenge, ralentissement payant ni traitement des webhooks ou robots GET. Examiner les agrégats de volume et les codes 4xx/5xx avant toute éventuelle décision de blocage. Bot Protection et DDoS restent inchangés; aucun passage à Priority ou à une offre payante additionnelle.
