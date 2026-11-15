const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp({
  databaseURL:
    "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app",
});
const db = admin.database();

const SITE = "https://wouaff.web.app";
const LOGO = `${SITE}/logo.png`;

// Social-media crawlers that read Open Graph tags. Everyone else gets the
// real SPA so humans never see this page.
const BOT_RE =
  /discordbot|twitterbot|facebookexternalhit|facebot|whatsapp|telegrambot|slackbot|slack-imgproxy|linkedinbot|pinterest|redditbot|embedly|vkshare|skypeuripreview|iframely|applebot|bingpreview/i;

const pseudoToKey = (pseudo) =>
  "@" + String(pseudo || "").replace(/\./g, "%2E");

const esc = (s) =>
  String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const stripMd = (t) =>
  String(t || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const firstImage = (content) => {
  const s = String(content || "");
  let m = s.match(/!\[[^\]]*\]\(\s*(https?:\/\/[^)\s]+)\s*\)/);
  if (m) return m[1];
  m = s.match(/https?:\/\/[^\s)\]]+\.(?:png|jpe?g|gif|webp|bmp)(?:\?\S*)?/i);
  return m ? m[0] : null;
};

const trunc = (s, n) => {
  const t = String(s || "").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

const ogPage = ({ title, description, url, image }) => `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="Wouaff">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
${image ? `<meta property="og:image" content="${esc(image)}">` : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
${image ? `<meta name="twitter:image" content="${esc(image)}">` : ""}
<script>window.location.replace(${JSON.stringify(url)});</script>
</head><body><a href="${esc(url)}">${esc(title)}</a></body></html>`;

const GENERIC = {
  title: "Wouaff — Réseau social Colibri",
  description:
    "Wouaff, le réseau social de la communauté Colibri : publications, profils certifiés, messagerie.",
  url: SITE + "/",
  image: LOGO,
};

const postOg = async (id) => {
  try {
    const snap = await db.ref(`postit/posts/${id}`).once("value");
    if (!snap.exists()) return null;
    const p = snap.val() || {};

    let pseudo = p.posterPseudo || "Utilisateur";
    let avatar = null;
    if (p.posterId) {
      const prof = await db.ref(`profils/${p.posterId}`).once("value");
      if (prof.exists()) {
        const v = prof.val() || {};
        if (v.pseudo) pseudo = v.pseudo;
        if (typeof v.avatarUrl === "string" && /^https?:/.test(v.avatarUrl)) {
          avatar = v.avatarUrl;
        }
      }
    }

    const content = stripMd(p.content || "");
    const postTitle = p.title ? stripMd(p.title) : "";
    const title = trunc(postTitle || content.slice(0, 80) || "Publication", 90);
    const description = trunc(
      postTitle ? content || `Publication de @${pseudo}` : content,
      200
    );
    const image = firstImage(p.content) || avatar || LOGO;

    return {
      title: `${title} — Wouaff`,
      description: description || `Publication de @${pseudo} sur Wouaff`,
      url: `${SITE}/posts/${encodeURIComponent(id)}`,
      image,
    };
  } catch (e) {
    console.log("postOg error", e);
    return null;
  }
};

const userOg = async (pseudo) => {
  try {
    const idSnap = await db.ref(`wouaffIds/${pseudoToKey(pseudo)}`).once("value");
    if (!idSnap.exists()) return null;
    const uid = idSnap.val();

    let name = pseudo;
    let bio = "";
    let avatar = null;
    const prof = await db.ref(`profils/${uid}`).once("value");
    if (prof.exists()) {
      const v = prof.val() || {};
      if (v.pseudo) name = v.pseudo;
      bio = stripMd(v.biography || v.bio || v.description || "");
      if (typeof v.avatarUrl === "string" && /^https?:/.test(v.avatarUrl)) {
        avatar = v.avatarUrl;
      }
    }

    return {
      title: `@${name} — Wouaff`,
      description: trunc(bio, 200) || `Profil de @${name} sur Wouaff`,
      url: `${SITE}/users/${encodeURIComponent(name)}`,
      image: avatar || LOGO,
    };
  } catch (e) {
    console.log("userOg error", e);
    return null;
  }
};

exports.ogPreview = functions.https.onRequest(async (req, res) => {
  const ua = req.headers["user-agent"] || "";
  const pathname = req.path || "/";

  let data = null;
  let m = pathname.match(/^\/posts\/([^/?#]+)/);
  if (m) data = await postOg(decodeURIComponent(m[1]));
  if (!data) {
    m = pathname.match(/^\/users\/([^/?#]+)/);
    if (m) data = await userOg(decodeURIComponent(m[1]));
  }
  if (!data) data = GENERIC;

  // Humans get the real SPA (fetched fresh so asset hashes stay current);
  // crawlers get the OG page.
  if (!BOT_RE.test(ua)) {
    try {
      const r = await fetch(`${SITE}/`);
      const html = await r.text();
      res.set("Content-Type", "text/html; charset=utf-8");
      return res.status(200).send(html);
    } catch (e) {
      console.log("SPA fetch failed, serving OG page", e.message);
    }
  }

  res.set("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(ogPage(data));
});
