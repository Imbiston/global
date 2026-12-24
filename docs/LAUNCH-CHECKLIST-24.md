# Checklist de lancement — 24 décembre

> Mise à jour : 21 décembre 2026. Cocher au fur et à mesure.

## 1. Sécurité (bloquants)
- [ ] App Check activé (reCAPTCHA v3) + `REACT_APP_APPCHECK_SITE_KEY` renseignée
- [ ] Enforcement App Check sur Auth / Realtime Database / Storage
- [ ] Clé API Firebase restreinte (domaines + APIs)
- [ ] Domaine ajouté dans Firebase Auth → Authorized domains
- [ ] `staff/` : uniquement les bons comptes
- [ ] Règles RTDB et Storage déployées (`firebase deploy --only database,storage`)

## 2. Légal
- [x] Mentions légales : éditeur « Global » (particulier sans entreprise), contact public, adresse postale sur demande, nom réel volontairement non publié
- [ ] Arbitrage LCEN / anonymat de l’éditeur : voir `docs/LAUNCH_READINESS.md` §2 (pseudonyme assumé ou création d’une entité)
- [x] Contact de signalement / réclamation publié (`global.support@icloud.com`, à surveiller)
- [x] Pages Privacy / Terms / Cookies / Legal à jour (DSA, RGPD, cookies, données, accessibilité)
- [x] Consentement âge + CGU à l’inscription (déjà en place)

## 3. Données
- [ ] Sauvegarde récente : `firebase database:get / --project wouaff --output backup-24.json`
- [ ] Sauvegarde conservée hors du dossier du projet
- [ ] Procédure de restauration testée au moins une fois

## 4. Build & déploiement
- [ ] `npm run build` OK
- [ ] `firebase deploy --only hosting` fait la veille (23/12), pas le jour J
- [ ] Version précédente gardée pour rollback (console Hosting)
- [ ] `.htaccess` / `_redirects` / `404.html` présents dans le build
- [ ] Test en ligne : accueil, rechargement d’un post, profil direct `/@pseudo`

## 5. Tests manuels (2 comptes, desktop + mobile)
- [ ] Inscription + vérification e-mail
- [ ] Connexion / déconnexion / mot de passe oublié
- [ ] Post texte, image, GIF, sondage, 600 caractères max
- [ ] Like, commentaire, réponse, repost, citation, enregistrement
- [ ] Message privé (chiffré), notification, badge non-lu
- [ ] Suivre / ne plus suivre, blocage, profil privé
- [ ] Traduction d’un post et d’un commentaire
- [ ] QR code de profil et d’invitation
- [ ] Signalement d’un post et d’un profil
- [ ] Suppression de compte + export de données
- [ ] Modération : suspension, bannissement, appel (compte test)

## 6. Modération
- [ ] Runbook lu (`docs/MODERATION-RUNBOOK.md`)
- [ ] Qui modère le 24-25 identifié
- [ ] Journal d’audit vérifié

## 7. Capacité & surveillance
- [ ] Capacité assumée (plan Spark : ~100 connexions) ou passage Blaze
- [ ] Usage surveillé dans la console Firebase
- [ ] Notifications push : prévenir qu’elles ne partent pas sans Blaze

## 8. Jour J
- [ ] Aucun déploiement de code le 24
- [ ] Message de lancement prêt (invitation / réseaux)
- [ ] Personne de garde pour les signalements
