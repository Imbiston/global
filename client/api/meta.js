// Real per-URL previews for crawlers that do not run JavaScript.
// /@user and /p/:id are rewritten here (see vercel.json): the function reads
// the public database, injects title / description / Open Graph tags into the
// SPA shell and returns it. Humans get the same app, with better meta.

const rateLimit = require("./_lib/rateLimit");
const {
  siteUrl,
  getJson,
  safeExternalUrl,
  setCommonHeaders,
  esc,
  textOf,
  firstImage,
} = require("./_lib/site");

// Turns a stored avatar/image reference into a real image URL.
// Internal images (/i/<id>) are served by /api/image; http(s) URLs are kept.
const imageUrl = (raw, SITE) => {
  const value = String(raw || "");
  const internal = value.match(/\/(?:img|i)\/([A-Za-z0-9_-]{8,40})/);
  if (internal) return `${SITE}/api/image?id=${internal[1]}`;
  return /^https?:\/\//i.test(value) ? value : "";
};

// A dead image URL (expired CDN link…) gives an empty preview: check it
// quickly and fall back to the Global logo. Private / local addresses and
// redirects are refused (SSRF protection).
const checkImage = async (url) => {
  const safe = await safeExternalUrl(url);
  if (!safe) return "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(safe, {
      method: "HEAD",
      signal: controller.signal,
      redirect: "manual",
    });
    clearTimeout(timer);
    const type = res.headers.get("content-type") || "";
    return res.ok && type.startsWith("image/") ? safe : "";
  } catch (e) {
    return "";
  }
};

const setMeta = (html, attribute, key, value) => {
  const tag = `<meta ${attribute}="${key}" content="${esc(value)}"/>`;
  const regex = new RegExp(`<meta ${attribute}="${key}" content="[^"]*"\\s*/?>`);
  if (regex.test(html)) return html.replace(regex, tag);
  return html.replace("</head>", `${tag}</head>`);
};

const inject = (
  html,
  { title, description, url, image, extraImages = [], type }
) => {
  let out = html.replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>`);
  out = setMeta(out, "name", "description", description);
  out = setMeta(out, "property", "og:title", title);
  out = setMeta(out, "property", "og:description", description);
  out = setMeta(out, "property", "og:url", url);
  out = setMeta(out, "property", "og:type", type);
  out = setMeta(out, "property", "og:image", image);
  out = setMeta(out, "name", "twitter:title", title);
  out = setMeta(out, "name", "twitter:description", description);
  out = setMeta(out, "name", "twitter:image", image);
  // Open Graph accepts several images: platforms pick the first valid one.
  const extras = extraImages
    .filter((src) => src && src !== image)
    .map((src) => `<meta property="og:image" content="${esc(src)}"/>`)
    .join("");
  return out.replace(
    "</head>",
    `${extras}<link rel="canonical" href="${esc(url)}"/></head>`
  );
};

module.exports = async (req, res) => {
  setCommonHeaders(res);
  const limit = rateLimit(req, 120);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter || 60));
    res.status(429).send("Too many requests");
    return;
  }

  const SITE = siteUrl();
  const { searchParams } = new URL(req.url, SITE);
  const username = searchParams.get("username");
  const postId = searchParams.get("id");

  let title = "Global";
  let description =
    "Global - the social network: share posts, follow creators, chat with end-to-end encrypted messages and get certified.";
  let image = SITE + "/assets/images/logo.png";
  const extraImages = [];
  let type = "website";
  let url = SITE + "/";

  try {
    if (username) {
      const name = String(username).replace(/^@/, "").toLowerCase();
      url = `${SITE}/@${name}`;
      const key = "@" + name.replace(/\./g, "%2E");
      const uid = await getJson("wouaffIds/" + encodeURIComponent(key));
      if (uid) {
        const profile = await getJson("profils/" + uid);
        if (profile && profile.pseudo) {
          const privateProfile =
            profile.privacy && profile.privacy.privateProfile === true;
          title = `@${profile.pseudo}`;
          description = privateProfile
            ? `Profil de @${profile.pseudo} sur Global.`
            : textOf(profile.bio) || `Profil de @${profile.pseudo} sur Global.`;
          if (!privateProfile) {
            // The member's own avatar, served as a real image URL.
            image = imageUrl(profile.avatarUrl, SITE) || image;
          }
          type = "profile";
        }
      }
    } else if (postId) {
      url = `${SITE}/p/${postId}`;
      const post = await getJson("postit/posts/" + encodeURIComponent(postId));
      if (post) {
        const pseudo = post.posterPseudo || "Global";
        // Title: pseudo (@pseudo)
        title = `${pseudo} (@${pseudo})`;
        // Text without raw markdown (images are shown by the OG image).
        const text = String(post.content || "")
          .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
          .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
          .replace(/https?:\/\/\S+/g, "")
          .replace(/[#*_`>~|]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        // Bottom line: the same numbers as the post buttons.
        const stats = [
          `❤ ${post.likeCount || 0}`,
          `👁 ${post.viewCount || 0}`,
          `🔁 ${post.repostCount || 0}`,
          `💬 ${post.commentCount || 0}`,
        ].join(" · ");
        // Post text first, then the stats on their own line.
        description = ((text ? text + "\n" : "") + stats).slice(0, 190);

        // OG images: the post's own image first, then the author's avatar.
        const postImage = imageUrl(firstImage(post.content), SITE);
        const poster = await getJson("profils/" + post.posterId);
        const avatar = imageUrl(poster && poster.avatarUrl, SITE);
        if (postImage) {
          image = postImage;
          if (avatar) extraImages.push(avatar);
        } else {
          image = avatar || SITE + "/assets/images/logo.png";
        }
        type = "article";
      }
    }
  } catch (e) {
    // Keep the generic preview on any read error.
  }

  // Internal images are served by our own function: trust them. External
  // ones are checked so a dead link never produces an empty preview.
  if (!image.startsWith(SITE + "/api/image")) {
    image = (await checkImage(image)) || SITE + "/assets/images/logo.png";
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const shell = await fetch(`${SITE}/index.html`, {
      redirect: "follow",
      signal: controller.signal,
    });
    const html = await shell.text();
    clearTimeout(timer);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
    res.status(200).send(
      inject(html, { title, description, url, image, extraImages, type })
    );
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(503).send("Service temporarily unavailable");
  }
};
