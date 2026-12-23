# Sécurité & modération - état et plan des chantiers restants

État au 23/12/2026. Tout ce qui est coché est implémenté, compilé et déployé.

## Fait
- [x] Audit des 8 systèmes (voir table du compte rendu).
- [x] Signalements catégorisés (8 motifs + précisions) pour les posts et les profils (`ReportDialog`).
- [x] Blocages appliqués côté backend : envoi de messages, lecture d'une conversation, index `userChats` (règles déployées).
- [x] File de modération filtrée/priorisée, détection spam/doublons, journal d'audit, appels (`ModerationView`, `ModerationSpam`, `ModerationAuditLog`, `ModerationAppeals`).
- [x] Anti-bot local (honeypot + délai + proof-of-work) sur inscription/connexion/suppression.

## Reste à faire (à exécuter un par un, dans l'ordre)

### 1. Notifications de sanction
But : prévenir l'utilisateur quand une action est prise (règle, mesure, durée, lien d'appel).
- Fichiers : `client/src/components/views/ModerationView.js`, `client/src/api/users.js`.
- À la décision (suspend / ban / avertissement), écrire un message du bot dans la conversation
  `chats/{uid}_{BOT}/msgs` (nœud déjà autorisé) : type, motif, durée, lien `/{uid}` vers l'appel.
- Réutiliser `sendBotNotice` de `api/users.js` (déjà présent).
- Règle : rien de nouveau, le nœud bot existe déjà.
- Test : suspendre un compte test → message reçu.

### 2. Historique de sécurité + sessions
But : page « Historique de sécurité » dans Paramètres → Sécurité.
- Données : nouveau nœud `postit/securityLog/{uid}/{eventId}` = `{ type, at, ua, ip? }`
  (types : login, logout, password_reset, email_change, settings_change).
- Règles : `{uid}` lecture/écriture par le propriétaire uniquement, validation stricte des champs,
  conservation limitée (supprimer les entrées de + de 90 jours via un script).
- Écriture : à la connexion/déconnexion (helpers auth) et à la réinitialisation du mot de passe.
- UI : liste chronologique (type, date, navigateur) + bouton « Tout effacer ».
- Limite honnête : Firebase ne permet pas de lister/révoquer les sessions distantes côté client ;
  on peut seulement afficher les connexions récentes et déconnecter l'appareil courant.

### 3. Centre d'assistance + tickets
But : espace d'aide.
- UI : nouvelle vue `/help` (liée dans les paramètres) avec 8 catégories, articles courts, FAQ et recherche.
- Formulaire de contact → `postit/supportTickets/{uid}/{ticketId}` =
  `{ subject, category, message, createdAt, status: "open"|"pending"|"resolved", replies? }`.
- Règles : création/lecture par le propriétaire, lecture/réponse staff, validation des longueurs.
- Vue staff : file des tickets dans `ModerationView` (onglet Support).
- Page « Mes demandes » dans `/help` avec l'historique et le statut.

### 4. Statuts et historique des signalements
But : traiter chaque dossier proprement.
- Étendre `postit/postReports/{postId}/{uid}` avec `status` (`pending|reviewed|resolved|rejected`),
  `reviewedBy`, `reviewedAt`, `action`.
- Règles : le reporter ne peut que créer son dossier ; seul le staff peut changer le statut.
- UI : dans `ModerationView`, actions « Classer sans suite / Supprimer le contenu / Avertir /
  Restreindre (durée) / Suspendre / Bannir / Transmettre à un admin », avec confirmation et
  enregistrement dans `postit/auditLog` (déjà existant).
- Restrictions temporaires : `postit/moderation/{uid}/until` (timestamp) vérifié par les règles
  (`now < until`) en plus de `suspended`.

### 5. Transparence publique
- Page `/moderation-rules` : règles de la communauté, contenus interdits, sanctions possibles, contestation.
- Lier depuis les paramètres (Informations légales) et le pied de page.

## Garde-fous pour la suite
- Ne jamais faire confiance au client : chaque action de modération est vérifiée par les règles.
- Ne pas dupliquer les systèmes existants.
- Valider `database.rules.json` (`ConvertFrom-Json`) et redéployer les règles après chaque modification.
- Recompiler (`npm run build`) et lancer les tests (`npm test`) après chaque chantier.
