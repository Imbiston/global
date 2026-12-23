# Modération — procédure de lancement (Global)

Ce document décrit comment modérer Global proprement, sans se mettre en difficulté
(obligations françaises / DSA, preuves, appels).

## 1. Qui peut modérer

- Staff uniquement : `staff/{uid} === true` (ou `profils/{uid}/isAdmin === true`).
- L'accès est vérifié **côté serveur** par les règles RTDB, pas seulement dans l'UI.
- Pour donner/retirer un droit : `staff/{uid}` (ou via le panneau admin local).

## 2. Ce qui est déjà en place

| Outil | Où |
|---|---|
| File de signalements (posts et profils) filtrée et triée par priorité | `/moderation` |
| Détection de spam / doublons / comptes à liens ou signalements | `/moderation` |
| Actions : suspension, bannissement, suppression, certification | `/moderation` |
| Journal d'audit staff (`postit/auditLog`) | `/moderation` |
| Appels des décisions (`postit/moderationAppeals`) + formulaire utilisateur | `/moderation` + profil |
| Signalements de posts et de profils | menu ⋮ des posts / profils |
| Masquage serveur du contenu suspendu/banni | règles RTDB |
| Blocage des écritures des comptes suspendus/bannis | règles RTDB |

## 3. Sanctions

- **Suspension** (`postit/moderation/{uid}/suspended`) : contenu masqué et écritures bloquées, compte réversible. Toujours indiquer un motif (`suspendedReason`).
- **Bannissement** (`.../banned`) : définitif, même effet. À réserver aux cas graves (harcèlement répété, contenu illégal, usurpation).
- Toujours remplir le motif : il est affiché à l'utilisateur et repris dans l'appel.
- Les actions sont tracées dans le journal d'audit : ne jamais agir depuis une autre session anonyme.

## 4. Traiter un signalement

1. Ouvrir `/moderation`, lire le signalement (priorité = nombre de signalements puis ancienneté).
2. Vérifier le contenu d'origine (ouvrir le post/profil).
3. Décider : ignorer, masquer/supprimer, suspendre, bannir.
4. Respecter la proportionnalité : un signalement isolé ne suffit pas à bannir.
5. Consigner la décision (le journal d'audit le fait automatiquement pour les actions staff).

## 5. Contenus illégaux (procédure)

- Ne pas s'auto-proclamer expert : en cas de contenu manifestement illégal (terrorisme, pédocriminalité, menaces), **ne pas le supprimer seul sans trace** : le signaler aux autorités compétentes (PHAROS / signalement.gouv.fr pour la France) en conservant les preuves, puis le déplacer en quarantaine via les outils staff.
- Les URL de signalement publiques sont dans `client/public/.well-known/security.txt` et les mentions légales.
- Délai indicatif : traiter le signalement d'urgence sous 24 h.

## 6. Appels

- L'utilisateur sanctionné peut écrire un appel (500 caractères max) depuis son profil ou `/moderation`.
- Un staff lit l'appel, vérifie la sanction d'origine, puis **Accepte** (lever la sanction) ou **Refuse** (motif conservé).
- Ne jamais traiter son propre appel.
- Les décisions sont tracées (statut, `decidedBy`, `decidedAt`).

## 7. Vie privée & preuves

- Ne pas diffuser les données personnelles des utilisateurs (captures, conversations).
- Conserver uniquement ce qui est nécessaire au traitement du dossier.
- Le staff ne doit pas utiliser son accès pour lire les messages privés sans raison de modération.

## 8. Contact public

- Garder une adresse de contact (et la réponse) dans les mentions légales
  et `security.txt` : les autorités et utilisateurs doivent pouvoir écrire.
- Prévoir qui répond pendant les fêtes de fin d'année (au moins une personne joignable le 24-25).

## 9. Avant lancement

- [ ] Vérifier que `staff/` contient les bons comptes (et personne d'autre).
- [ ] Tester une suspension et un bannissement sur un compte de test.
- [ ] Tester un appel de bout en bout.
- [ ] Vérifier que le journal d'audit s'écrit (règles déployées).
- [ ] Décider qui modère le 24-25.
