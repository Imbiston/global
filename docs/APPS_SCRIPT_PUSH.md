# Envoyer les notifications push gratuitement (Apps Script)

Ce script envoie les notifications web push **sans plan Blaze**, depuis le cloud
Google gratuit d'Apps Script. Il tourne toutes les minutes et utilise le service
account Firebase que le projet possède déjà.

## Ce dont tu as besoin

- Le fichier `admin/serviceAccount.json` (déjà présent, jamais commité).
- Le push activé au moins une fois sur le site : **Réglages → Compte → Enable on
  this device** (cela enregistre le token de l'appareil dans Firebase).
- Un compte Google (le même que Firebase, c'est plus simple).

## Installation (une seule fois)

1. Va sur **https://script.google.com** → **Nouveau projet**.
2. Remplace tout le contenu de `Code.gs` par le contenu de
   `scripts/apps-script-push.js`.
3. Menu **Paramètres du projet** (icône engrenage) → **Propriétés du script** →
   ajoute deux propriétés :
   - `SERVICE_ACCOUNT_JSON` : colle **tout** le contenu de
     `admin/serviceAccount.json` (une seule ligne JSON).
   - `DATABASE_URL` :
     `https://wouaff-default-rtdb.europe-west1.firebasedatabase.app`
4. Dans l'éditeur, choisis la fonction **`setup`** puis clique **Exécuter**.
   Google demande l'autorisation : accepte (elle est nécessaire pour contacter
   Firebase et créer le déclencheur).
5. C'est tout : un déclencheur `sendPushes` toutes les minutes est créé.

## Tester

- Active le push sur le site, puis provoque une notification (like, commentaire,
  follow) : elle arrive sous une minute.
- Tu peux aussi envoyer un test immédiat depuis le panneau admin local
  (`node admin/server.js` → onglet Comptes → Push test).

## Si ça bloque

- `Cannot read properties of null (reading 'replace')` : ancienne version du
  script. Recopie le fichier actuel dans `Code.gs`.
- `SERVICE_ACCOUNT_JSON is not valid JSON` : la propriété doit contenir **tout**
  le fichier `serviceAccount.json`, du `{` initial au `}` final, sur une ligne.
- `Could not sign the JWT: private_key is invalid or incomplete` : la clé a été
  tronquée en collant le JSON. Recolle le fichier entier.
- `OAuth token error` : la clé est révoquée ou invalide ; régénère-la dans la
  console Firebase.

## Limites (compte Google gratuit)

- Les notifications arrivent avec **jusqu'à ~1 minute de délai**.
- Quotas Apps Script : ~20 000 requêtes HTTP/jour et 90 min d'exécution/jour.
  Très suffisant pour un petit réseau.
- Le script s'arrête si tu supprimes le déclencheur (Executions →
  Déclencheurs dans Apps Script).

## Sécurité

- La clé du service account reste dans les propriétés du script (côté Google),
  jamais dans le site ni dans le dépôt.
- Si tu soupçonnes une fuite, révoque/renouvelle la clé dans la console Firebase
  et remplace `SERVICE_ACCOUNT_JSON`.

## Alternative 「clé en main」 : OneSignal

Si tu préfères un service géré (dashboard, API, pas de script), OneSignal est
gratuit jusqu'à ~10 000 abonnés. Crée une app sur onesignal.com, donne-moi
l'App ID, et je remplace l'intégration FCM actuelle par OneSignal.
