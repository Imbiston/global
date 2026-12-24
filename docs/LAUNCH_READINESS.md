# Mise en ligne de Global — état des lieux

> Dernière vérification : 15 décembre 2026. Ce document liste ce qui est prêt,
> ce qui bloque une publication publique, et la capacité réelle du site.

## Verdict rapide

| Scénario | Verdict |
|---|---|
| Petite communauté (~10 personnes en même temps) | Utilisable, sous réserve des points légaux ci-dessous |
| 100 personnes en même temps | Limite du plan gratuit atteinte (100 connexions) + bande passante insuffisante avec les images en base64 |
| Publication grand public | Pas encore : App Check, vérification e-mail, identité de l'éditeur et sauvegardes automatiques manquent |

## 1. Sécurité

### Fait
- Règles Realtime Database durcies : lecture par post (profil privé, followers,
  blocage deux sens, sourdine, staff), compteurs et index protégés.
- Suspension/bannissement stockés hors des données modifiables par l'utilisateur
  (`postit/moderation/<uid>`), appliqués côté serveur.
- Panneau de modération staff : signalements, posts, utilisateurs, certifications.
- Anti-usurpation : pseudo/@ liés au profil, `posterPseudo`/`commenterPseudo`
  vérifiés, chats limités à exactement 2 participants, cartes officielles
  affichées uniquement dans le vrai chat du bot.
- XSS : pas de `dangerouslySetInnerHTML`, Markdown sans HTML brut, liens
  filtrés (http/https/mailto), preuves de certification assainies.
- Aucun secret n'est versionné (`git ls-files` vérifié : pas de `.env`, pas de
  clé de service). Les clés Firebase web sont publiques par conception.
- CSP stricte, HSTS, en-têtes de sécurité, source maps désactivées.
- App Check : le code est prêt mais `REACT_APP_APPCHECK_SITE_KEY` est vide.

### Reste à faire
- [ ] Activer **App Check** (console Firebase → App Check → reCAPTCHA v3) et
      renseigner `REACT_APP_APPCHECK_SITE_KEY` : sans ça, l'API peut être
      scriptée avec la clé publique.
- [ ] Vérification de l'adresse e-mail à l'inscription (réduit les faux comptes
      et améliore la récupération de compte).
- [ ] Rate limits réels : ceux du client sont contournables.
- [ ] Ancien serveur Express/Mongo (`server.js`, `controllers/`, `admin/`) :
      non déployé sur glo-bal.vercel.app ; si un jour il est mis en ligne, il faut
      corriger la fuite de hash de mot de passe (`populate("poster")`), passer
      `jsonwebtoken` en 9.x avec algorithme imposé, et protéger le panneau admin.
- [ ] Mises à jour majeures des dépendances (`firebase@10`, `react-router@6.3`,
      `react-scripts@5`) : à planifier, la plupart des avis sont transitifs ou
      de build.

## 2. Légal / RGPD

### Fait
- Pages Privacy, Terms, Cookies et Legal Notice complètes.
- Case "âge minimum" + acceptation des conditions à l'inscription, enregistrée
  dans `profils/<uid>/legalConsent`.
- Export des données et suppression du compte dans les réglages.
- `security.txt` et contact de signalement publiés.
- Fonts auto-hébergées (plus aucun appel à Google Fonts) : meilleure conformité
  RGPD et performance.
- Pas de cookies publicitaires ni de tracking.

### Reste à faire
- [ ] **Identité de l'éditeur (arbitrage LCEN)** : choix actuel = particulier sans
      entreprise, publié sous le nom « Global », avec contact public et adresse
      sur demande, sans nom/prénom ni adresse publique (voir `LegalView.js`).
      Attention : l'article 6-III de la LCEN exige normalement le nom ou la
      dénomination, l'adresse, le téléphone, l'e-mail et le directeur de la
      publication. L'anonymat total n'est donc **pas strictement conforme** :
      soit on assume ce choix pour un projet personnel non commercial, soit on
      crée une entité (micro-entreprise / EURL / association) dont les
      informations officielles sont publiques au registre mais pas affichées
      telles quelles sur le site.
- [ ] Responsabilités **DSA** : point de contact, notification de contenu
      illégal, motifs de modération, recours utilisateur, transparence.
- [ ] Contrat de sous-traitance (DPA) avec Google Firebase, registre des
      traitements, durées de conservation réellement appliquées.
- [ ] Vérification de l'âge / consentement parental selon les pays visés.
- [ ] Médiateur de la consommation nommé si tu vends des abonnements.
- [ ] Politique d'accessibilité (déclaration, contact).

## 3. Capacité (plan gratuit Spark)

Limites Spark : **100 connexions simultanées** à la Realtime Database,
1 Go stocké, 10 Go téléchargés par mois ; Hosting 10 Go/mois ; Cloud Functions
indisponibles.

| Charge | Ce qui se passe |
|---|---|
| 10 utilisateurs | Confortable : quelques connexions, bande passante raisonnable |
| 100 utilisateurs | On atteint la limite de 100 connexions (1 onglet = 1 connexion) ; un 2e onglet ou un rafraîchissement mal fermé bloque les suivants |
| Images base64 en base | Chaque avatar/bannière lue consomme la bande passante (10 Go/mois) et le stockage (1 Go) |

Conséquences concrètes :
- Les **notifications push ne partent pas** (la Function `sendPushNotification`
  n'est pas déployée) : seules les notifications dans l'app fonctionnent.
- Le **siteGate** anti-bot serveur et les aperçus OG dynamiques sont inactifs.
- Avec beaucoup d'images, la bande passante sera dépassée avant 100 utilisateurs.

Pistes sans payer Blaze :
- Activer **Firebase Storage** (palier gratuit : 5 Go stockés, 1 Go/jour
  téléchargé) pour les images, ou rester en base64 en acceptant la limite.
- Éviter les doubles onglets, garder les images compressées.
- Surveiller l'usage dans la console Firebase.
- Assumer une capacité réelle de l'ordre de 50–100 connexions maximum.

## 4. Performance

- Bundle : ~3,6 Mo au total, JS principal ~1,26 Mo ; vues chargées en lazy.
- Service worker (offline + cache des assets) actif en production.
- Le fil lit chaque post séparément pour respecter la confidentialité
  (`postIndex` puis lecture par post) avec un cache de 60 s : ça tient pour une
  petite base, mais devient coûteux avec des milliers de posts.
- Avatars : résolution mise en cache par pseudo dans la session.

## 5. Sauvegardes

Une sauvegarde manuelle de la base a été exportée le 15/12/2026
(`rtdb-backup-*.json`, à conserver hors du dossier du projet). **Il n'y a pas
de sauvegarde automatique** sur ce plan : à refaire régulièrement
(`firebase database:get / --project wouaff --output backup.json`).

## 6. Checklist avant d'ouvrir au public

- [ ] Compléter l'identité de l'éditeur et la page Legal
- [ ] Activer App Check + vérification e-mail
- [ ] Choisir la capacité assumée (petite communauté) ou passer à Blaze
- [ ] Faire une sauvegarde récente
- [ ] Tester manuellement sur mobile et desktop : inscription, post, commentaire,
      like, message chiffré, signalement, suspension, suppression de compte
- [ ] Prévoir qui répond aux signalements / contenus illégaux (contact publié)
