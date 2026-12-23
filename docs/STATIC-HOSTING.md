# Héberger Global sur un hébergeur HTML statique (sans serveur Node)

Le site est une SPA React : après `npm run build`, le dossier `client/build`
contient tout le site (HTML, JS, CSS, images). Aucun serveur Node n'est requis.

## 1. Construire

```
cd client
npm run build
```

Puis envoie **tout le contenu de `client/build/`** à la racine de ton hébergement
(pas le dossier `build` lui-même).

## 2. Routage (le seul point qui demande une config)

Les URLs sont « propres » (`/@biston`, `/p/<id>`…). Un hébergeur statique doit
renvoyer `index.html` quand un fichier demandé n'existe pas, sinon un
rechargement sur une page interne donne une 404.

Le build contient déjà trois solutions, selon ton hébergeur :

| Hébergeur | Fichier fourni | À faire |
|---|---|---|
| Apache (OVH, Hostinger, Ionos…) | `.htaccess` | Rien (mod_rewrite activé). Vérifie que les fichiers cachés ont été envoyés. |
| Netlify / Cloudflare Pages | `_redirects` | Rien. |
| GitHub Pages ou hôte qui sert `404.html` | `404.html` | Rien : il mémorise l'URL, renvoie sur l'app, qui restaure la page. |
| Autre hôte sans fallback | — | Activer « SPA / single page app » ou « rewrite to index.html » dans le panneau, sinon `/#/route` (hash routing) serait nécessaire. |

`_redirects` et `.nojekyll` commencent par `_`/`.` : sur GitHub Pages,
`.nojekyll` empêche de les ignorer.

## 3. Firebase

- **Domaines autorisés** : ajoute ton domaine dans Firebase Console → Authentication
  → Settings → Authorized domains, sinon la connexion échoue.
- **App Check** : si l'enforcement est activé, enregistre aussi ce domaine.
- **Fonctions** (`ogPreview`, `siteGate`, push) : non disponibles sur un hébergeur
  tiers ; le site fonctionne sans, seuls les aperçus OG dynamiques et le push
  manquent.
- Les règles de la base et du stockage restent les mêmes (elles ne dépendent pas
  de l'hébergeur).

## 4. Vérification rapide

Après envoi :
1. ouvre la racine : la page d'accueil doit s'afficher ;
2. navigue vers un post puis **recharge (F5)** : tu dois rester sur le post ;
3. teste `https://ton-domaine/@biston` en direct ;
4. connecte-toi (domaine autorisé requis).
