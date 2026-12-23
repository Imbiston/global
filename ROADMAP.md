# Roadmap (demandes utilisateur)

Priorités issues de la liste fournie (items 2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,19,20,21).

## 2) Règles Firebase (RTDB/Storage) renforcées
- Analyse faite (`database.rules.json`) : règles globales fermées, validations présentes sur beaucoup de chemins, vérifs staff/UIDs hardcodés répétées. Points à revoir : 
  - `profils` : le write racine `$uid` refuse toute création si `!newData.exists()` dans une branche étrange ? (ligne ~15 : `.write": "auth != null && auth.uid === $uid && !newData.exists()"` semble empêcher les mises à jour normales — à vérifier, probablement une règle trop restrictive/incorrecte). Cela mérite une vérification urgente.
  - Beaucoup de logique métier dans les règles (notifications, chats, invites) — complexe mais présent.
  - Règles Storage non inspectées dans ce repo (peut-être ailleurs). Recommandation : tests de règles + refactor progressif, idéalement logique sensible via Cloud Functions.
- Sécuriser signalements/bans/modération davantage ; éviter écritures client abusives.

## 3) Rate limiting côté serveur réel (ou alternative)
- `server.js` (legacy Mongo/Socket) a un rate limit mémoire sur `/api/*` (300/min) — non utilisé par le flux Firebase principal du front actuel. Recommandation : App Check + limites via Cloud Functions si APIs sensibles, ou règles Firebase strictes.

## 4) Âge minimum + mentions légales cohérentes
- Partiel : inscription (`SignupView`) demande confirmation d’âge et acceptation CGU/Politique. `LegalView` contient des mentions mais reste à compléter juridiquement (décision âge mini, coordonnées complètes, etc.).

## 5) Export de données / suppression de compte
- Flow utilisateur (demande export / suppression) + traitement (manuel au départ ou automatisé) + délais indiqués.
- Endpoint ou procédure documentée.

## 6) Accessibilité (a11y)
- Quelques ajustements mineurs faits (aria sur certains boutons). Audit axe complet non réalisé ; à faire (focus, contrastes, modales).

## 7) PWA
- Fait : `client/public/offline.html` ajouté. `manifest.json` présent (vérifié). Reste : stratégie cache SW plus poussée (Workbox/réseau-first) si souhaité.

## 8) Notifications poussées fiables + préférences granulaires
- Préférences (mentions, replies, likes, DMs) stockées par user; respecter côté envoi (Cloud Functions idéalement).
- Tests navigateurs (Chrome/Firefox/Safari iOS) et fallback.

## 9) Fil “Mentions” / onglet profil
- Définir source de données (index `mentions` ou requête). Ajouter onglet “Mentions” sur profil ou page dédiée.
- UI + pagination.

## 10) Recherche améliorée (filtres, tri, hashtags later)
- Filtres (utilisateurs vs posts), tri (récence, popularité si métriques), UX claire.
- Préparer modèle hashtags.

## 11) Hashtags + page/fil par tag
- Fait (côté client, MVP) : `#tag` parsé/liens vers `/tag/:tag`, page `TagView` qui scanne les posts récents RTDB et affiche ceux contenant le tag. Reste (idéal) : indexation `hashtags/{tag}/posts` pour perf/complétude.

## 12) Brouillons multiples / sauvegarde auto visible
- Plusieurs brouillons (liste) ou au moins indication “brouillon sauvegardé” + récupération claire.

## 13) Messages : read receipts, “en train d’écrire…”, pièces jointes contrôlées
- Read receipts (champ lu par message ou dernier lu). Typing indicator (présence éphémère). PJ : types/taille, scan/limites.

## 14) Panneau admin web dans l’app (protégé rôles)
- Routes protégées staff/admin, actions auditables (logs), remplacer usages client-only risqués.

## 15) File de signalements : statut, notes, historique
- Modèle `reports/{id}` avec `status`, `assignee`, `notes[]`, `updatedAt`. UI admin (local ou web).

## 16) Anti-spam
- Cooldown posts, limite liens, mots-clés; idéalement règles/Functions + sanctions progressives.

## 19) Pagination/lazy load cohérente
- Fait (partiel) : “Load more” ajouté dans la recherche de posts (`SearchView`). Reste : Following, Notifications (temps réel/structure), autres listes.

## 20) Images : compression client, tailles, srcset si pertinent
- Compresser avant upload (canvas/ lib légère), limites claires, dimensions max, variantes optionnelles.

## 21) Bundle / perfs build
- Analyser bundle (CRA), réduire dépendances lourdes, vérifier lazy loading routes.

---
Notes : beaucoup d’items nécessitent décisions produit + backend (Firebase Functions) ou audits manuels. Ce fichier sert de backlog ; prioriser P0/P1/P2 avec toi.