// Dynamic sitemap served at /sitemap.xml (rewrite in vercel.json).
// Built at request time from the public database indexes, cached at the edge.

const rateLimit = require("./_lib/rateLimit");
const { siteUrl, getJson, esc, setCommonHeaders } = require("./_lib/site");

const STATIC_PAGES = [
  "/",
  "/search",
  "/colibri-plus",
  "/privacy",
  "/terms",
  "/cookies",
  "/legal",
  "/wiki",
];

module.exports = async (req, res) => {
  setCommonHeaders(res);
  const limit = rateLimit(req, 30);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter || 60));
    res.status(429).send("Too many requests");
    return;
  }

  const SITE = siteUrl();
  const urls = STATIC_PAGES.map((p) => SITE + p);

  try {
    const [postIndex, ids] = await Promise.all([
      getJson("postit/postIndex"),
      getJson("wouaffIds"),
    ]);
    Object.keys(postIndex || {}).forEach((id) => {
      urls.push(`${SITE}/p/${id}`);
    });
    Object.keys(ids || {}).forEach((key) => {
      // Keys look like "@pseudo".
      if (key.startsWith("@") && ids[key]) {
        urls.push(`${SITE}/${key}`);
      }
    });
  } catch (e) {
    // Serve at least the static pages.
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (loc) => `  <url>
    <loc>${esc(loc)}</loc>
  </url>`
  )
  .join("\n")}
</urlset>
`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=600");
  res.status(200).send(xml);
};
