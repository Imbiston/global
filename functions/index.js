const functions = require("firebase-functions");
const admin = require("firebase-admin");
const { onValueCreated } = require("firebase-functions/v2/database");
const { onUserDeleted } = require("firebase-functions/v2/auth");
const { onObjectFinalized } = require("firebase-functions/v2/storage");
const os = require("os");
const { onRequest } = require("firebase-functions/v2/https");
const { getMessaging } = require("firebase-admin/messaging");
const fs = require("fs");
const path = require("path");

admin.initializeApp({
  databaseURL:
    "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app",
});
const db = admin.database();

const SITE = "https://glo-bal.vercel.app";
const LOGO = `${SITE}/assets/images/logo.png`;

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

const isPrivateProfile = (profile) =>
  !!(profile && profile.privacy && profile.privacy.privateProfile === true);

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
<meta property="og:site_name" content="Global">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
${image ? `<meta property="og:image" content="${esc(image)}">` : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
${image ? `<meta name="twitter:image" content="${esc(image)}">` : ""}
<meta http-equiv="refresh" content="0;url=${esc(url)}">
</head><body><a href="${esc(url)}">${esc(title)}</a></body></html>`;

const GENERIC = {
  title: "Global — Social network",
  description:
    "Global: share posts, follow creators, chat with end-to-end encrypted messages and get certified.",
  url: SITE + "/",
  image: LOGO,
};

// Server-side bot gate. Static files are still served directly by Firebase
// Hosting; every SPA route goes through this function first.
const WIKI_URL = "https://www.wikipedia.org/";
const ORIGIN_FILE = path.join(__dirname, "origin.html");

const GOOD_BOT =
  /googlebot|bingbot|twitterbot|facebookexternalhit|linkedinbot|whatsapp|telegrambot|discordbot|slackbot|slack-imgproxy|pinterest|redditbot|embedly|vkshare|skypeuripreview|iframely|applebot(?!-extended)/i;
const BAD_BOT =
  /gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|anthropic-ai|perplexitybot|perplexity|ccbot|bytespider|ddgbot|applebot-extended|google-extended|amazonbot|meta-externalagent|cohere|youbot|webzio|imagesiftbot|ai2bot|diffbot|omgili|scrapy|playwright|puppeteer|selenium|headlesschrome|phantomjs|curl|wget|python-requests|python-urllib|node-fetch|undici|axios|okhttp|go-http-client|libwww-perl|openai|langchain|litellm/i;
const GENERIC_BOT =
  /bot|crawler|crawl|spider|scraper|slurp|yandex|baidu|ahrefs|semrush/i;

const isBot = (ua) =>
  BAD_BOT.test(ua) || (GENERIC_BOT.test(ua) && !GOOD_BOT.test(ua));

const setSecurityHeaders = (res) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.set("Cross-Origin-Resource-Policy", "same-site");
  res.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.set("X-Permitted-Cross-Domain-Policies", "none");
};

exports.siteGate = onRequest(async (req, res) => {
  setSecurityHeaders(res);
  const ua = req.headers["user-agent"] || "";
  const pathname = req.path || "";

  if (pathname.indexOf("/__bot_trap") !== -1 || isBot(ua)) {
    res.set("Cache-Control", "no-store");
    return res.redirect(302, WIKI_URL);
  }

  try {
    const html = fs.readFileSync(ORIGIN_FILE, "utf8");
    res.set("Content-Type", "text/html; charset=utf-8");
    res.set("Cache-Control", "no-cache, must-revalidate");
    return res.status(200).send(html);
  } catch (e) {
    console.log("siteGate: origin.html unavailable", e);
    return res.status(503).send("Service temporarily unavailable");
  }
});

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
        // Never expose a private account's post through a link preview.
        if (isPrivateProfile(v)) return null;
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
      title: `${title} — Global`,
      description: description || `Publication de @${pseudo} sur Global`,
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
      if (isPrivateProfile(v)) {
        // Do not leak the bio/avatar of a private profile in link previews.
        return {
          title: `@${name} — Global`,
          description: "Profil privé sur Global",
          url: `${SITE}/@${encodeURIComponent(name)}`,
          image: LOGO,
        };
      }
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
  setSecurityHeaders(res);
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
      const html = fs.readFileSync(ORIGIN_FILE, "utf8");
      res.set("Content-Type", "text/html; charset=utf-8");
      return res.status(200).send(html);
    } catch (e) {
      console.log("SPA shell read failed, serving OG page", e.message);
    }
  }

  res.set("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(ogPage(data));
});

// Purge any legacy escrowed E2EE private keys (now owner-unwritable) and
// notification data when an account is deleted.
exports.cleanupDeletedUser = onUserDeleted(async (event) => {
  const uid = event.data.uid;
  const updates = {};
  [
    `postit/e2eKeys/${uid}`,
    `postit/notifications/${uid}`,
    `postit/pushTokens/${uid}`,
  ].forEach((p) => {
    updates[p] = null;
  });
  await db.ref().update(updates);
});

// Sends a web push whenever a notification is created for a user.
exports.sendPushNotification = onValueCreated(
  "/postit/notifications/{uid}/{notifId}",
  async (event) => {
    const uid = event.params.uid;
    const notif = event.data.val() || {};

    const tokensSnap = await db.ref(`postit/pushTokens/${uid}`).get();
    if (!tokensSnap.exists()) return;
    const tokens = Object.keys(tokensSnap.val() || {});
    if (!tokens.length) return;

    const url =
      notif.url ||
      (notif.postId
        ? `/p/${notif.postId}`
        : notif.actorPseudo
          ? `/@${notif.actorPseudo}`
          : "/notifications");

    const response = await getMessaging().sendEachForMulticast({
      tokens,
      notification: {
        title: "Global",
        body: notif.text || "You have a new notification",
      },
      data: { url },
      webpush: {
        fcmOptions: { link: SITE + url },
        notification: { icon: LOGO },
      },
    });

    // Drop tokens that are no longer valid (uninstalled, expired...).
    const stale = [];
    response.responses.forEach((r, i) => {
      if (!r.success) stale.push(tokens[i]);
    });
    await Promise.all(
      stale.map((token) =>
        db.ref(`postit/pushTokens/${uid}/${token}`).remove()
      )
    );
  }
);

// Storage rules trust the declared Content-Type; verify the actual file bytes
// and delete anything that is not really an image (blocks HTML/JS uploads).
const IMAGE_MAGIC = [
  { type: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    type: "image/png",
    test: (b) =>
      b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  },
  {
    type: "image/gif",
    test: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38,
  },
  {
    type: "image/webp",
    test: (b) =>
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
];

exports.verifyUploadedImage = onObjectFinalized(async (event) => {
  const object = event.data;
  if (!object.name || !object.name.startsWith("post-images/")) return;

  const file = admin.storage().bucket(object.bucket).file(object.name);
  const tmp = path.join(os.tmpdir(), "global-img-" + Date.now());
  try {
    await file.download({ destination: tmp });
    const head = Buffer.alloc(12);
    const fd = fs.openSync(tmp, "r");
    try {
      fs.readSync(fd, head, 0, 12, 0);
    } finally {
      fs.closeSync(fd);
    }
    const declared = String(object.contentType || "").toLowerCase();
    const match = IMAGE_MAGIC.find((m) => m.type === declared);
    if (!match || !match.test(head)) {
      await file.delete({ ignoreNotFound: true });
    }
  } catch (e) {
    console.log("verifyUploadedImage error", e.message);
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch (e) {
      // Temp file already gone.
    }
  }
});
