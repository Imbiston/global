import { useI18n } from "../helpers/i18n";

// Moderation strings live here until they are merged into helpers/i18n.js.
// Every string still goes through the global t() first, so a key added to
// DICT later automatically wins over this local fallback.
export const MOD_DICT = {
  en: {
    "mod.tab.appeals": "Appeals",
    "mod.tab.audit": "Audit log",
    "mod.filter.all": "All",
    "mod.filter.posts": "Post reports",
    "mod.filter.users": "User reports",
    "mod.filter.placeholder": "Filter by author, reason or ID…",
    "mod.filter.empty": "No report matches the filters.",
    "mod.priority": "Priority {count}",
    "mod.reports.count": "{count} report(s)",
    "mod.spam.title": "Spam / duplicates",
    "mod.spam.loading": "Analyzing posts…",
    "mod.spam.empty": "No spam pattern detected.",
    "mod.spam.duplicates": "{count} identical posts",
    "mod.spam.author": "Author: @{username}",
    "mod.spam.openPost": "Open post",
    "mod.spam.linksTitle": "Accounts with many links",
    "mod.spam.links": "{count} links",
    "mod.spam.reportsTitle": "Accounts with many reports",
    "mod.spam.reports": "{count} reports",
    "mod.spam.excerptFallback": "(no text)",
    "mod.audit.title": "Staff audit log",
    "mod.audit.empty": "No staff action recorded yet.",
    "mod.audit.loading": "Loading…",
    "mod.audit.by": "by @{name}",
    "mod.audit.target": "target: {uid}",
    "mod.appeals.title": "Moderation appeals",
    "mod.appeals.empty": "No pending appeal.",
    "mod.appeals.pending": "{count} pending",
    "mod.appeals.reason": "Reason",
    "mod.appeals.currentStatus": "Current status: {status}",
    "mod.appeals.suspended": "Suspended",
    "mod.appeals.banned": "Banned",
    "mod.appeals.none": "No sanction",
    "mod.appeals.accept": "Accept",
    "mod.appeals.refuse": "Refuse",
    "mod.appeals.accepted": "Appeal accepted.",
    "mod.appeals.refused": "Appeal refused.",
    "mod.appeals.error": "Unable to update the appeal.",
    "mod.appeals.openProfile": "Open profile",
    "mod.appeals.decidedBy": "Decided by @{name}",
    "mod.appeals.status.pending": "Pending",
    "mod.appeals.status.accepted": "Accepted",
    "mod.appeals.status.refused": "Refused",
    "mod.appeals.suspendedReason": "Suspension reason: {reason}",
    "mod.appeals.bannedReason": "Ban reason: {reason}",
    "mod.appeal.formTitle": "Appeal this decision",
    "mod.appeal.formHelp":
      "Explain why you think this decision is wrong. The team will review it.",
    "mod.appeal.placeholder": "Your message (max. 500 characters)",
    "mod.appeal.submit": "Send appeal",
    "mod.appeal.sending": "Sending…",
    "mod.appeal.sent": "Appeal sent. The team will review it.",
    "mod.appeal.exists": "You already have a pending appeal.",
    "mod.appeal.tooLong": "Your message is too long (max. 500).",
    "mod.appeal.empty": "Write a message first.",
    "mod.appeal.refusedHint":
      "Your last appeal was refused. You can send a new one.",
    "mod.appeal.error": "Unable to send the appeal.",
    "mod.action.suspend": "Account suspended",
    "mod.action.unsuspend": "Suspension lifted",
    "mod.action.ban": "Account banned",
    "mod.action.unban": "Ban lifted",
    "mod.action.delete_post": "Post deleted",
    "mod.action.grant_cert": "Certification granted",
    "mod.action.revoke_cert": "Certification revoked",
    "mod.action.dismiss_report": "Post report dismissed",
    "mod.action.dismiss_user_report": "User report dismissed",
    "mod.action.dismiss_all_reports": "All post reports dismissed",
    "mod.action.appeal_accept": "Appeal accepted",
    "mod.action.appeal_refuse": "Appeal refused",
  },
  fr: {
    "mod.tab.appeals": "Appels",
    "mod.tab.audit": "Journal",
    "mod.filter.all": "Tous",
    "mod.filter.posts": "Signalements de posts",
    "mod.filter.users": "Signalements de profils",
    "mod.filter.placeholder": "Filtrer par auteur, motif ou ID…",
    "mod.filter.empty": "Aucun signalement ne correspond aux filtres.",
    "mod.priority": "Priorité {count}",
    "mod.reports.count": "{count} signalement(s)",
    "mod.spam.title": "Spam / doublons",
    "mod.spam.loading": "Analyse des posts…",
    "mod.spam.empty": "Aucun schéma de spam détecté.",
    "mod.spam.duplicates": "{count} posts identiques",
    "mod.spam.author": "Auteur : @{username}",
    "mod.spam.openPost": "Ouvrir le post",
    "mod.spam.linksTitle": "Comptes avec beaucoup de liens",
    "mod.spam.links": "{count} liens",
    "mod.spam.reportsTitle": "Comptes avec beaucoup de signalements",
    "mod.spam.reports": "{count} signalements",
    "mod.spam.excerptFallback": "(sans texte)",
    "mod.audit.title": "Journal du staff",
    "mod.audit.empty": "Aucune action du staff enregistrée.",
    "mod.audit.loading": "Chargement…",
    "mod.audit.by": "par @{name}",
    "mod.audit.target": "cible : {uid}",
    "mod.appeals.title": "Appels de modération",
    "mod.appeals.empty": "Aucun appel en attente.",
    "mod.appeals.pending": "{count} en attente",
    "mod.appeals.reason": "Motif",
    "mod.appeals.currentStatus": "Statut actuel : {status}",
    "mod.appeals.suspended": "Suspendu",
    "mod.appeals.banned": "Banni",
    "mod.appeals.none": "Aucune sanction",
    "mod.appeals.accept": "Accepter",
    "mod.appeals.refuse": "Refuser",
    "mod.appeals.accepted": "Appel accepté.",
    "mod.appeals.refused": "Appel refusé.",
    "mod.appeals.error": "Impossible de mettre à jour l'appel.",
    "mod.appeals.openProfile": "Ouvrir le profil",
    "mod.appeals.decidedBy": "Décidé par @{name}",
    "mod.appeals.status.pending": "En attente",
    "mod.appeals.status.accepted": "Accepté",
    "mod.appeals.status.refused": "Refusé",
    "mod.appeals.suspendedReason": "Motif de suspension : {reason}",
    "mod.appeals.bannedReason": "Motif du bannissement : {reason}",
    "mod.appeal.formTitle": "Contester cette décision",
    "mod.appeal.formHelp":
      "Explique pourquoi tu penses que cette décision est erronée. L'équipe l'examinera.",
    "mod.appeal.placeholder": "Ton message (500 caractères max.)",
    "mod.appeal.submit": "Envoyer l'appel",
    "mod.appeal.sending": "Envoi…",
    "mod.appeal.sent": "Appel envoyé. L'équipe l'examinera.",
    "mod.appeal.exists": "Tu as déjà un appel en attente.",
    "mod.appeal.tooLong": "Ton message est trop long (500 max.).",
    "mod.appeal.empty": "Écris d'abord un message.",
    "mod.appeal.refusedHint":
      "Ton dernier appel a été refusé. Tu peux en envoyer un nouveau.",
    "mod.appeal.error": "Impossible d'envoyer l'appel.",
    "mod.action.suspend": "Compte suspendu",
    "mod.action.unsuspend": "Suspension levée",
    "mod.action.ban": "Compte banni",
    "mod.action.unban": "Bannissement levé",
    "mod.action.delete_post": "Post supprimé",
    "mod.action.grant_cert": "Certification accordée",
    "mod.action.revoke_cert": "Certification retirée",
    "mod.action.dismiss_report": "Signalement de post ignoré",
    "mod.action.dismiss_user_report": "Signalement de profil ignoré",
    "mod.action.dismiss_all_reports": "Tous les signalements du post ignorés",
    "mod.action.appeal_accept": "Appel accepté",
    "mod.action.appeal_refuse": "Appel refusé",
  },
};

// Resolve a key through the global dictionary first, then the local
// moderation fallback. `{var}` placeholders are replaced in both cases.
export const withModFallback = (t, lang, key, vars) => {
  let value = t(key);
  if (value === key) {
    value =
      (MOD_DICT[lang] && MOD_DICT[lang][key]) || MOD_DICT.en[key] || key;
  }
  if (vars) {
    Object.keys(vars).forEach((name) => {
      value = value.replace(
        new RegExp("\\{" + name + "\\}", "g"),
        String(vars[name])
      );
    });
  }
  return value;
};

export const useModT = () => {
  const { t, lang } = useI18n();
  return (key, vars) => withModFallback(t, lang, key, vars);
};
