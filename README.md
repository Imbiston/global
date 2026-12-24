<div align="center">

![Global — bannière](docs/assets/banner.svg)

# Global

**Le réseau social, en bleu.** Une application web moderne, sombre et fluide : posts, messages chiffrés, communauté, modération et confidentialité réellement appliquée côté serveur.

[![React](https://img.shields.io/badge/React-18-149ECA?logo=react&logoColor=white&style=for-the-badge)](https://react.dev)
[![Material UI](https://img.shields.io/badge/MUI-5-1976D2?logo=mui&logoColor=white&style=for-the-badge)](https://mui.com)
[![Firebase](https://img.shields.io/badge/Firebase-10-FFCA28?logo=firebase&logoColor=black&style=for-the-badge)](https://firebase.google.com)
[![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white&style=for-the-badge)](https://nodejs.org)
[![Unlicense](https://img.shields.io/badge/Licence-Unlicense-2EA44F?style=for-the-badge)](LICENSE)

[![Stars](https://img.shields.io/github/stars/Imbiston/global?style=flat-square&logo=github&label=stars)](https://github.com/Imbiston/global/stargazers)
[![Dernier commit](https://img.shields.io/github/last-commit/Imbiston/global?style=flat-square&label=dernier%20commit)](https://github.com/Imbiston/global/commits/main)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-1976D2?style=flat-square&logo=github)](SECURITY.md)
[![Fait avec](https://img.shields.io/badge/fait%20avec-bleu%20%F0%9F%92%99-0D1117?style=flat-square)](https://glo-bal.vercel.app)

<br>

| 🌐 Site | 📡 API publique | 📖 Wiki | 🛡️ Sécurité |
| :---: | :---: | :---: | :---: |
| **[glo-bal.vercel.app](https://glo-bal.vercel.app)** | **[`/api/v1`](docs/PUBLIC-API.md)** | **[Wiki (14 pages)](client/src/components/views/WikiView.js)** | **[SECURITY.md](SECURITY.md)** |

</div>

---

## ✨ Ce que fait Global

Une interface sombre aux accents bleus, construite avec des formes *squircle* et *pill*, pensée pour être agréable sur mobile comme sur ordinateur.

![Aperçu des fonctionnalités](docs/assets/showcase.svg)

### Fil & expression
- Posts Markdown, édition, suppression, reposts, mention `@` et hashtags `#`
- Sondages, GIF, images, aperçus de liens, traduction des posts
- J'aime / j'aime pas, commentaires imbriqués, favoris, vues
- Fil « Pour toi » / « Abonnements », recherche, tendances, tags, profils similaires

### Vie sociale
- Profils personnalisables (avatar, bannière, bio, ville, pays, site), badges de certification et de Business
- Abonnements, suggestions basées sur les centres d'intérêt, liste des abonnés
- Messagerie privée **chiffrée de bout en bout** (clés locales, E2EE), bloquable côté serveur
- Notifications dans l'application, modèle Global Plus, parrainage

### Confidentialité & sécurité
- Paramètres de confidentialité qui **modifient réellement les règles de la base** (profil privé, qui peut me contacter, activité, etc.)
- Blocages appliqués côté serveur sur les messages, la lecture des chats et l'index `userChats` — pas un simple masquage UI
- Signalements catégorisés (**8 motifs** + détails facultatifs) sur posts et profils
- Console de modération staff : signalements, sanctions, appels, certifications, journal d'audit
- Anti-bot maison sur connexion / inscription / suppression de compte (honeypot + délai + preuve de travail)
- Erreurs affichées en texte clair et traduit, jamais de message technique brut de Firebase
- En-têtes de sécurité (CSP, HSTS), source maps désactivées, polices auto-hébergées, aucun cookie publicitaire

> **Transparence :** l'état détaillé des chantiers de sécurité et de modération est suivi dans [`docs/SECURITY-MODERATION-PLAN.md`](docs/SECURITY-MODERATION-PLAN.md). Les inscriptions et connexions peuvent être temporairement fermées selon la configuration des providers Firebase.

---

## 🏗️ Architecture

![Schéma d'architecture](docs/assets/architecture.svg)

| Couche | Technologie | Rôle |
| --- | --- | --- |
| Interface | React 18, Material UI 5, Phosphor Icons | SPA responsive, routes chargées à la demande, i18n EN/FR/ES/DE/IT/PT |
| Temps réel | Firebase Auth + Realtime Database | Comptes, données live, **`database.rules.json`** comme source de vérité pour l'accès |
| Hébergement | Firebase Hosting + Vercel | Site statique + functions API v1 en lecture seule |
| API publique | Node.js (Vercel Functions) | `GET /api/v1/posts`, `/api/v1/profile`, `/api/v1/stats` — CORS `*`, rate-limit, anti-SSRF |
| Résilience | Service worker, cache profil, anti-bot | Mode hors-ligne des assets, contrôle de fréquence et protections anti-bot |

---

## 🔌 API publique v1

Lecture seule, sans clé pour les données déjà publiques, avec les mêmes règles de visibilité que l'application (profils privés, blocages, modération).

```bash
# Derniers posts publics (filtres : id, author, q, sort, limit, offset, since, until, hasMedia)
curl "https://glo-bal.vercel.app/api/v1/posts?limit=10&sort=recent"

# Profil public
curl "https://glo-bal.vercel.app/api/v1/profile?username=global"

# Statistiques agrégées (aucune identité)
curl "https://glo-bal.vercel.app/api/v1/stats"
```

Documentation complète : [`docs/PUBLIC-API.md`](docs/PUBLIC-API.md).

---

## 🚀 Démarrage en local

Prérequis : **Node.js 22.x** et un projet Firebase (Auth + Realtime Database).

```bash
git clone https://github.com/Imbiston/global.git
cd global/client
npm install
cp .env.example .env
```

Renseigne les variables `REACT_APP_FIREBASE_*` dans `client/.env` à partir de ta console Firebase, puis :

```bash
npm start          # développement (http://localhost:3000)
npm run build      # build de production
```

Pour déployer les règles et l'hébergement :

```bash
firebase deploy --only database,hosting --project wouaff
```

---

## 📁 Structure du dépôt

```text
.
├── client/            # Application React (src/, public/, api/ Vercel Functions)
├── functions/         # Cloud Functions Firebase
├── scripts/           # SEO, build inline, push Apps Script, maintenance
├── cloudflare/        # Worker de protection edge
├── admin/             # Outils d'administration locaux (identifiants hors Git)
├── docs/              # Documentation & visuels README (docs/assets/)
├── database.rules.json# Règles Realtime Database (source de vérité)
├── firebase.json      # Configuration Hosting / Database / Functions
└── soon.html          # Page autonome « bientôt disponible »
```

---

## 📚 Documentation

<details>
<summary><b>Ouvrir l'index complet</b></summary>

| Document | Contenu |
| --- | --- |
| [`docs/PUBLIC-API.md`](docs/PUBLIC-API.md) | API v1, limites et feuille de route bots |
| [`docs/SECURITY-MODERATION-PLAN.md`](docs/SECURITY-MODERATION-PLAN.md) | État et chantiers restants sécurité & modération |
| [`docs/LAST-AUDIT-SUMMARY.md`](docs/LAST-AUDIT-SUMMARY.md) | Synthèse du dernier audit |
| [`docs/AUDIT-REPORT.md`](docs/AUDIT-REPORT.md) | Rapport d'audit détaillé |
| [`docs/MODERATION-RUNBOOK.md`](docs/MODERATION-RUNBOOK.md) | Procédure pour l'équipe de modération |
| [`docs/RECOMMENDATION-ENGINE.md`](docs/RECOMMENDATION-ENGINE.md) | Algorithme de suggestions et profils similaires |
| [`docs/LAUNCH_READINESS.md`](docs/LAUNCH_READINESS.md) | État de préparation, capacité et limites connues |
| [`docs/LAUNCH-CHECKLIST-24.md`](docs/LAUNCH-CHECKLIST-24.md) | Checklist de lancement |
| [`docs/APPS_SCRIPT_PUSH.md`](docs/APPS_SCRIPT_PUSH.md) | Envoi des notifications push via Apps Script |
| [`docs/STATIC-HOSTING.md`](docs/STATIC-HOSTING.md) | Hébergement statique |
| [`docs/CLOUDFLARE_SETUP.md`](docs/CLOUDFLARE_SETUP.md) | Configuration Cloudflare |
| [`SECURITY.md`](SECURITY.md) | Politique de divulgation responsable & `security.txt` |
| [`LICENSE`](LICENSE) | Licence Unlicense (domaine public) |

</details>

---

## 🤝 Contribuer & signaler

Les contributions, corrections et idées sont bienvenues : ouvre une *issue* ou une *pull request*.

- **Bug ou vulnérabilité :** suis la procédure de [`SECURITY.md`](SECURITY.md) (contact privé avant toute publication).
- **Signaler un contenu :** directement depuis l'application, via le bouton « Signaler » sur un post ou un profil.

---

<div align="center">

<img src="docs/assets/logo.png" alt="Logo Global" width="56" />

**Global** · construit avec React, Firebase et beaucoup de bleu 💙  
[Retour en haut](#global) · [glo-bal.vercel.app](https://glo-bal.vercel.app)

</div>
