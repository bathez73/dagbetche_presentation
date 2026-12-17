# Collecte Dagbétché

En production sur Vercel, définir COLLECTE_ACTIVE=true, ALLOWED_ORIGIN=https://dagbetche.vercel.app, CHALLENGE_SECRET (secret aléatoire d’au moins 32 caractères), GCP_PROJECT_ID, GCP_PROJECT_NUMBER, GCP_SERVICE_ACCOUNT_EMAIL, GCP_WORKLOAD_IDENTITY_POOL_ID et GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID. Redéployer après modification.

Utiliser la fédération OIDC de Vercel avec le compte de service Google autorisé à créer les documents Firestore. Restreindre la fédération au projet et à l’environnement de production. Garder les règles Firestore fermées aux clients. Ne jamais déposer de clé privée. Limiter les requêtes vers les deux routes API dans le pare-feu Vercel.

Le CAPTCHA visuel signé expire en dix minutes. Le serveur crée un document par défi dans enquete_jeunes ou enquete_professionnels. Une confirmation exige un accusé de création Firestore. Activer la politique TTL sur deleteAfter pour les deux groupes de collections (90 jours, ou une heure pour les tests, puis délai de traitement Firestore). Exclure les documents test=true des analyses. Le texte exact TEST - EXCLURE DE L ETUDE dans un champ libre identifie un test.

Lancer npm test avec Node 22 ou plus récent. Vérifier les deux formulaires après chaque déploiement.
