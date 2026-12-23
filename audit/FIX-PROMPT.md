# FIX-PROMPT — Global / Wouaff

Contexte : React 18 (CRA) + Firebase Auth / Realtime Database / Storage + Cloud Functions.
Règles : `database.rules.json`, `storage.rules`, configuration : `firebase.json`.
Rapport détaillé : `audit/AUDIT-REPORT.md`.

## Déjà corrigé (ne pas refaire)
- Règles business : organisation existante + invitation obligatoire ; cohérence `businessMembers`.
- Lecture `postit/moderation` réservée aux comptes connectés.
- Correspondance exacte des IDs de `chats`/`userChats` (`beginsWith(uid + '_') || endsWith('_' + uid)`).
- Validation des notifications (`type` autorisé, `postId` existant, compatible avec les anciennes notifications).
- Écriture `postIndex` séparée des hashtags.
- Bug `DataSnapshot.forEach` (callback à retour implicite) : toujours utiliser des accolades `{ }` dans les callbacks de snapshot.
- `postToJSON` conserve `poll`, `image`, `hashtags`.

## À faire

### 1. App Check (console + code)
- Créer une clé reCAPTCHA v3 dans Google Cloud / Firebase Console → App Check.
- Renseigner `REACT_APP_APPCHECK_SITE_KEY` dans `client/.env`, puis activer l'enforcement sur Auth, Realtime Database et Storage.
- Le code d'initialisation existe déjà dans `client/src/firebase.js`.
- Vérifier que les Functions restent accessibles (enregistrer l'app Functions dans App Check).

### 2. Restriction de la clé API Firebase
- Google Cloud Console → APIs & Services → Credentials → clé utilisée par l'app web.
- Restreindre aux APIs réellement utilisées (Identity Toolkit, Realtime Database, Storage, Firebase Installations, FCM, App Check) et aux domaines autorisés (`wouaff.web.app`, `localhost` en dev).

### 3. `userChats` : spoofing de `lastMessage`/`unread`
- `database.rules.json`, nœud `postit/userChats/$uid/$chatId`.
- Module `client/src/api/messages.js` : identifie les champs écrits par un participant dans l'index de l'autre participant.
- Piste : limiter ces écritures à un `update` atomique accompagné du message réel (multi-path) et valider `lastMessage` par rapport à `chats/$chatId/msgs`.

### 4. Backend MERN legacy
- **Fait** : archivé dans `archive/legacy-mern/` (git mv) ; `npm run server` pointe dessus. `admin/` reste local.
- Reste éventuellement : changer le mot de passe MongoDB et supprimer le `.env` local si ce backend ne sert plus du tout.

### 5. Montée de version Firebase
- `client/package.json` : Firebase 10 → 13 (breaking). **Prérequis** : Node ≥ 24.12 (l'environnement actuel est en Node 22 → upgrade testé puis annulé).
- Ensuite tester `npm run build` et les parcours : auth, RTDB, storage, push.
- Les modules vulnérables signalés (`@grpc/grpc-js`, `undici`) ne sont pas inclus dans le bundle actuel (Firestore non utilisé), donc pas d'urgence.

### 6. Images / Storage
- `storage.rules` : déjà limité au propriétaire, 5 Mo, images uniquement.
- Optionnel : scan antivirus via Cloud Function avant publication, et purge des fichiers orphelins.

## Règles pour l'agent qui reprend
- Ne jamais supprimer un fichier sans preuve qu'il n'est plus référencé.
- Toujours valider `database.rules.json` (`ConvertFrom-Json`) et déployer via `firebase deploy --only database` après modification.
- Recompiler le client (`npm run build`) après tout changement de code.
- Ne pas divulguer de secrets ; ne jamais committer `.env` ni `serviceAccount.json`.
