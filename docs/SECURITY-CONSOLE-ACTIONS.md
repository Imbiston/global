# Actions de sécurité à faire dans la console (non automatisables)

Ces actions nécessitent ton compte Google / Firebase. Le code est déjà prêt
(cf. `client/src/firebase.js`, `firebase.json`).

## 1. App Check (recommandé, priorité haute)

But : empêcher les scripts et bots d'utiliser ton projet Firebase (et limiter
les abus d'écriture).

1. https://console.firebase.google.com/project/wouaff/appcheck
2. Onglet **Apps** → ton app web → enregistrer avec **reCAPTCHA v3**.
3. Créer une clé reCAPTCHA v3 : https://www.google.com/recaptcha/admin/create
   (domaines : `wouaff.web.app` et, pour le dev, `localhost`).
4. Ajouter la clé dans `client/.env` :
   `REACT_APP_APPCHECK_SITE_KEY=<la_clé>` puis rebuild/déploiement.
5. API sertices → **Enforcement** : activer pour **Authentication**,
   **Realtime Database** et **Storage** (commencer par un mode « metrics only »
   quelques jours pour vérifier avant d’enforcer).
6. Cloud Functions : les fonctions sont appelées via Hosting rewriting ; si
   nécessaire, enregistrer l'app Functions dans App Check.

## 2. Restriction de la clé API Firebase

But : une clé API Firebase Web est publique par nature ; il faut la limiter.

1. https://console.cloud.google.com/apis/credentials?project=wouaff
2. Identifier la clé utilisée (`REACT_APP_FIREBASE_API_KEY`).
3. **Restrictions relatives aux applications** → sites web autorisés :
   `https://wouaff.web.app/*`, `https://wouaff.firebaseapp.com/*`,
   `http://localhost:3002/*` (dev uniquement).
4. **Restrictions relatives aux API** → limiter aux APIs réellement utilisées :
   - Identity Toolkit API
   - Firebase Realtime Database Management / Firebase Rules
   - Firebase Storage
   - Firebase Installations API
   - Cloud Messaging
   - Firebase App Check
5. Enregistrer et tester l'app en ligne + en local.

## 3. Vérifications complémentaires

- Google Cloud → **Audit des clés / comptes de service** : régénérer la clé
  `admin/serviceAccount.json` si elle a pu circuler, et garder le fichier hors
  de tout dossier servi par un serveur web.
- Changer le mot de passe MongoDB si le `.env` local a pu être exposé.
- Activer **Dependabot / alertes de sécurité** sur le dépôt GitHub.

## 4. Après mise à jour de Node (≥ 24.12)

```
cd client
npm install firebase@latest
npm run build
```
Puis tester connexion, feed, messages et notifications push avant déploiement.
