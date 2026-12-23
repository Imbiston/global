# Audit de sécurité — Global / Wouaff

Date : 2026-12-19
Portée : dépôt complet (`client/`, `functions/`, `admin/`, backend Express/Mongo legacy, règles Firebase)
Méthode : revue de code statique (scan outil + analyse manuelle), vérification des données et des règles déployées via Firebase CLI, build et tests de non-régression.

## 1. Architecture réellement utilisée

| Couche | Technologie | Déployé ? |
|---|---|---|
| Frontend | React 18 (Create React App), MUI 5, Phosphor icons, react-markdown 8 | Oui (Firebase Hosting `wouaff.web.app`) |
| Auth | Firebase Authentication (email/mot de passe) | Oui |
| Base de données | Firebase Realtime Database (`wouaff-default-rtdb`, europe-west1) | Oui |
| Stockage fichiers | Firebase Storage (`post-images/{uid}/…`) | Oui |
| Backend serveur | Cloud Functions v2 (`siteGate`, `ogPreview`, `sendPushNotification`) | Oui |
| Backend legacy | Express + MongoDB + Socket.io + JWT (`server.js`, `controllers/`, `models/`, `routes/`, `middleware/`) | Non utilisé par l'application actuelle (code hérité du template MERN) |
| Panneau admin | Express local + Firebase Admin SDK (`admin/server.js`, 127.0.0.1:5050) | Local uniquement |

Aucun système de paiement n'est présent dans la pile active : les points « prix / quantités / promotions / webhooks » ne s'appliquent pas ici.

## 2. Synthèse

- Vulnérabilités / risques identifiés : **12** (un constat initial a été invalidé après vérification, voir §3.3)
- Risques corrigés ou durcis pendant cet audit : **5** (règles business, lecture `postit/moderation`, correspondance exacte des IDs de `chats`, validation des `notifications`, hôtes privés bloqués dans les aperçus de liens)
- Correctifs d'intégrité supplémentaires : **3** (gestion d'erreurs business, écriture `postIndex`, bug d'itération des snapshots)
- Mitigé de fait : avis dépendances (modules vulnérables absents du bundle de production)
- Restants (nécessitent une action console, un refactor ou une décision produit) : **4**
- Failles critiques exploitables confirmées dans la pile active : **0**

## 3. Constats détaillés

### 3.1 Vérifié et solide (aucune action)
- **XSS** : aucun `dangerouslySetInnerHTML`, `innerHTML`, `eval` ou `new Function` dans `client/src`. Les contenus utilisateurs passent par `react-markdown` (échappement React) et les liens/images sont filtrés (`SAFE_HREF = /^(https?:|mailto:)/i`, `SAFE_IMG = /^https?:\/\//i`).
- **Secrets dans Git** : `.env` (racine et `client/`), `admin/serviceAccount.json`, `*.pem`, `*.key` sont ignorés par `.gitignore` et **absents de l'historique Git** (vérifié avec `git log --all`). La clé Firebase Web (`REACT_APP_FIREBASE_API_KEY`) est publique par nature pour une app web Firebase.
- **Secrets dans le bundle de production** : vérifié dans `client/build/static/js/*.js` — aucune occurrence de `private_key`, `BEGIN PRIVATE KEY`, `service_account`, `MONGODB_URI`. Les modules vulnérables (`grpc`, `undici`, `webchannel`) n'y sont pas non plus.
- **En-têtes HTTP** : CSP stricte, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options` via `frame-ancestors` (voir `firebase.json`).
- **Règles RTDB** : racine `.read/.write: false`, isolation par utilisateur pour `savedPosts`, `notifications`, `userChats`, `E2E keys`, `pushTokens`, `follows` ; écriture exige `email_verified` ; profils privés et blocages/mutes respectés ; `staff` non lisible publiquement ; admin via `staff`/UID.
- **Storage** : écriture limitée au propriétaire (`uid`), taille < 5 Mo, types `image/(jpeg|png|webp|gif)`.
- **Admin** : serveur lié à `127.0.0.1` uniquement, clé de service non exposée au client.
- **Emails / mot de passe** : gestion par Firebase Auth (réinitialisation, vérification email).

### 3.2 Vulnérabilités et risques

| # | Gravité | Problème | Emplacement | Statut |
|---|---|---|---|---|
| 1 | Moyenne | Un utilisateur pouvait s'affilier lui-même à n'importe quel compte « business » (aucune preuve de consentement de l'entreprise) | `database.rules.json` (`postit/business`) | **Durci** : l'organisation doit exister et avoir invité le membre (sauf compte officiel). Consentement total impossible sans serveur de confiance → reste une limite |
| 2 | Moyenne | Rate limiting uniquement côté client (contournable) ; aucune limite de débit côté bases | `client/src/helpers/rateLimit.js`, RTDB | Restant : activer App Check en mode « enforcement » et/ou des quotas |
| 3 | Info | Vérifié : la session stockée dans `localStorage` ne contient **aucun jeton** (`token: ""`), seulement des champs publics. `isAdmin` local ne sert qu'à l'UI et les règles RTDB le re-vérifient côté serveur | `client/src/helpers/authHelper.js` | **Non-problème** (constat invalidé) |
| 4 | Moyenne | Restriction de la clé API Firebase Web à vérifier | Console Google Cloud | Restant : restreindre aux domaines/APIs utilisés |
| 5 | Faible | `postit/moderation` lisible publiquement (qui est suspendu/banni) | `database.rules.json` | **Corrigé partiellement** : lecture réservée aux utilisateurs connectés (`auth != null`) ; le détail par utilisateur reste lisible par les membres connectés (nécessaire au masquage côté UI) |
| 6 | Faible | `chats/$chatId` : lecture si `$chatId.contains(auth.uid)` (risque théorique de collision de sous-chaîne) | `database.rules.json` | **Corrigé** : correspondance exacte par segment (`beginsWith(uid + '_')` ou `endsWith('_' + uid)`) partout, déployé |
| 7 | Faible | Un participant peut modifier `lastMessage`/`unread` d'un chat | `database.rules.json` (`userChats`) | Restant |
| 8 | Faible | N'importe qui peut créer une notification chez autrui avec un texte/`type` forgés (hameçonnage interne) | `database.rules.json` (`notifications`) | **Durci** : `type` limité à like/comment/reply/follow/repost, `postId` doit exister. Le texte reste contrôlé par l'émetteur (limite du modèle client) |
| 9 | Info | Images : `storage.rules` existe mais **le client n'utilise pas Firebase Storage** ; les images passent par `postit/images` (RTDB) : lecture publique par ID non devinable, écriture propriétaire, MIME image + 600 Ko validés. Pas d'antivirus. | `storage.rules`, `postit/images` | **Acceptable** / faible |
| 10 | Faible | Panneau admin sans authentification (mais loopback seulement) | `admin/server.js` | Restant : garder en local |
11 | Faible | Backend MERN hérité + `MONGODB_URI` dans `.env` local (non versionné). S'il était déployé, surface d'attaque séparée non auditée en profondeur | `server.js`, `controllers/`, `.env` | **Archivé** dans `archive/legacy-mern/` (git mv, historique conservé, script `npm run server` mis à jour). `.env` local inchangé |
| 12 | Info | Dépendances : avis npm sur des dépendances transitives de Firebase 10 (`@grpc/grpc-js`, `undici`) et sur `react-scripts` (dev). Correctif disponible seulement via Firebase 13 (breaking) | `client/package-lock.json` | **Mitigé de fait** : `grpc`, `undici` et `webchannel` ne sont pas inclus dans le bundle de production. Montée en version testée puis annulée : Firebase 13 exige Node ≥ 24.12 (environnement actuel : Node 22). À refaire après mise à jour de Node |
| 13 | Moyenne | Aperçu de lien : une URL de post pouvait faire requêter par le navigateur du visiteur des hôtes locaux/privés (localhost, routeur, machines du LAN) | `client/src/components/Markdown.js` | **Corrigé** : hôtes privés/loopback (IPv4/IPv6), URLs avec identifiants et protocoles non http(s) refusés avant tout `fetch` |

### 3.3 Constat invalidé après vérification
- **Jeton en `localStorage`** : la session stockée contient `token: ""` (`buildSessionUser`). Aucun ID token Firebase n'est persisté par le code applicatif ; Firebase Auth gère lui-même sa session (IndexedDB). Le drapeau `isAdmin` local n'ouvre aucun droit réel (toutes les actions admin sont contrôlées par les règles RTDB). Aucune action requise.
- **Route `/moderation`** : `PrivateRoute` ne vérifie que la connexion, mais `ModerationView` vérifie elle-même `isStaff(user.userId)` en base avant d'afficher les outils, et les règles bloquent toute écriture non-staff. Pas d'escalade de privilèges.

### 3.4 Backend Express/MongoDB hérité (non déployé)
Code conservé dans le dépôt mais absent de la pile servie par Firebase Hosting. Constats de revue rapide, à traiter si ce serveur est un jour redéployé :
- JWT `x-access-token` avec `isAdmin` embarqué dans le jeton (privilège figé jusqu'à expiration/rotation de `TOKEN_KEY`).
- `app.set("trust proxy", 1)` + rate limit par IP : contournable si le serveur n'est pas derrière un proxy de confiance.
- Pas de Helmet (en-têtes gérés à la main), pas de test d'expiration de session centralisé.
- `MONGODB_URI` présent dans le `.env` local non versionné.
Recommandation : archiver ou supprimer ce backend s'il n'est plus utilisé, et changer le mot de passe MongoDB par précaution.

## 4. Corrections appliquées

1. **Règles `postit/business`** (`database.rules.json`) : validation que `orgUid` correspond à un profil existant et qu'une invitation de cette organisation existe pour le membre (exception pour le compte officiel Global). Règles déployées sur `wouaff`.
2. **`postit/businessMembers`** : l'entrée membre doit correspondre à l'organisation déclarée dans `postit/business/{memberUid}`.
3. **Gestion d'erreurs** des opérations business (`CertifiedBadge.js`) : plus de promesse rejetée non gérée (les erreurs sont retournées et affichées).
4. **Intégrité des posts** (`api/posts.js`) : l'index `postIndex` est écrit séparément des hashtags ; une erreur ne peut plus faire disparaître un post du feed.

Bug fonctionnel majeur découvert et corrigé au passage : `DataSnapshot.forEach` s'arrête quand le callback renvoie une valeur truthy. 18 callbacks implicites (`ids.push(...)`, `ids.add(...)`, …) tronquaient les listes à 1 élément (posts, abonnés, likes, chats, notifications, blocs…). Corrigés dans `api/posts.js`, `api/recommendations.js`, `api/messages.js`, `api/users.js`, `api/saved.js`, `components/{LeftNav,Navbar,BottomNav,PageTitleManager}.js`, `views/{MessengerView,NotificationsView}.js`, `helpers/{blocks,e2e}.js`. Vérifié contre la base réelle : 18/18 posts lus au lieu de 1.

## 5. Tests effectués

- `npm run build` (client) : succès après chaque lot de corrections.
- Lecture de la base avec le SDK Firebase (script Node jetable, supprimé ensuite) : index 18 entrées, 18 posts lisibles.
- Lecture publique REST : `postit/postIndex`, `postit/posts`, `postit/business` → HTTP 200.
- Vérification `git log --all -- .env admin/serviceAccount.json` : aucun commit.
- Règles déployées puis relues via `/.settings/rules` : présence des nœuds `business*`.
- `npm audit --omit=dev` : avis transitifs Firebase/grpc (voir #12).

## 6. Actions restantes recommandées

1. Activer **App Check** (reCAPTCHA v3) et son enforcement sur Auth/RTDB/Storage.
2. Restreindre la **clé API Firebase** (domaines autorisés + APIs) dans Google Cloud Console.
3. Supprimer ou archiver le **backend MERN legacy** et son `.env` (et changer le mot de passe Mongo s'il a jamais été exposé).
4. Restreindre la lecture de `postit/moderation` aux staff et à l'utilisateur concerné.
5. Planifier la mise à jour **Firebase 10 → 13** (dépendances vulnérables).
6. Garder `admin/serviceAccount.json` hors du dossier servi par un serveur web ; le régénérer en cas de doute.
