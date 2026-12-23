// Real per-URL previews for crawlers that do not run JavaScript.
// /@user and /p/:id are rewritten here (see vercel.json): the function reads
// the public database, injects title / description / Open Graph tags into the
// SPA shell and returns it. Humans get the same app, with better meta.

const rateLimit = require("./_lib/rateLimit");
const { siteUrl, getJson, esc, textOf, firstImage } = require("./_lib/site");

const setMeta = (html, attribute, key, value) => {
  const tag = `<meta ${attribute}="${key}" content="${esc(value)}"/>`;
  const regex = new RegExp(`<meta ${attribute}="${key}" content="[^"]*"\\s*/?>`);
  if (regex.test(html)) return html.replace(regex, tag);
  return html.replace("</head>", `${tag}</head>`);
};

const inject = (html, { title, description, url, image, type }) => {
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
  return out.replace("</head>", `<link rel="canonical" href="${esc(url)}"/></head>`);
};

module.exports = async (req, res) => {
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
  let image = SITE + "/logo.png";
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
          if (
            !privateProfile &&
            /^https?:\/\//i.test(profile.avatarUrl || "")
          ) {
            image = profile.avatarUrl;
          }
          type = "profile";
        }
      }
    } else if (postId) {
      url = `${SITE}/p/${postId}`;
      const post = await getJson("postit/posts/" + encodeURIComponent(postId));
      if (post) {
        const text = textOf(post.content);
        title = text
          ? text.slice(0, 60)
          : `Post de @${post.posterPseudo || "Global"}`;
        description = (text || "Publication sur Global.").slice(0, 160);
        image = firstImage(post.content) || SITE + "/logo.png";
        type = "article";
      }
    }
  } catch (e) {
    // Keep the generic preview on any read error.
  }

  try {
    const shell = await fetch(`${SITE}/index.html`, { redirect: "follow" });
    const html = await shell.text();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
    res.status(200).send(
      inject(html, { title, description, url, image, type })
    );
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(503).send("Service temporarily unavailable");
  }
};
