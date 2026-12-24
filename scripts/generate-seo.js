// Generates the dynamic sitemap.xml after `npm run build` (no paid Firebase
// function): static pages + public posts + public profiles read from the
// database with the local service account.
//
// Profile/post preview meta tags are NOT pre-generated as one file per page:
// the single SPA shell (index.html) reads the URL and fills them at runtime
// (see the inline script in client/public/index.html), so the build folder
// never contains one HTML file per profile.
//
// Run by the hosting predeploy hook, or manually: node scripts/generate-seo.js

const fs = require("fs");
const path = require("path");
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");

const ROOT = path.resolve(__dirname, "..");
const BUILD = path.join(ROOT, "client", "build");
const SITE = "https://glo-bal.vercel.app";
const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app";
const KEY_PATH =
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  path.join(ROOT, "admin", "serviceAccount.json");

const STATIC_PAGES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/search", changefreq: "weekly", priority: "0.6" },
  { path: "/colibri-plus", changefreq: "monthly", priority: "0.8" },
  { path: "/privacy", changefreq: "yearly", priority: "0.3" },
  { path: "/terms", changefreq: "yearly", priority: "0.3" },
  { path: "/cookies", changefreq: "yearly", priority: "0.2" },
  { path: "/legal", changefreq: "yearly", priority: "0.2" },
];

const esc = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const isoDate = (ms) => new Date(ms || Date.now()).toISOString().slice(0, 10);

const sitemapXml = (urls) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${esc(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}${
      u.changefreq ? `\n    <changefreq>${u.changefreq}</changefreq>` : ""
    }${u.priority ? `\n    <priority>${u.priority}</priority>` : ""}
  </url>`
  )
  .join("\n")}
</urlset>
`;

const main = async () => {
  if (!fs.existsSync(path.join(BUILD, "index.html"))) {
    console.error("No build found. Run `npm run build` in client/ first.");
    process.exit(1);
  }
  if (!fs.existsSync(KEY_PATH)) {
    console.error("Missing service account at " + KEY_PATH);
    process.exit(1);
  }

  if (!getApps().length) {
    initializeApp({
      credential: cert(require(path.resolve(KEY_PATH))),
      databaseURL: DATABASE_URL,
    });
  }
  const db = getDatabase();

  const urls = STATIC_PAGES.map((page) => ({
    loc: SITE + page.path,
    changefreq: page.changefreq,
    priority: page.priority,
  }));

  const [postsSnap, profilsSnap, moderationSnap] = await Promise.all([
    db.ref("postit/posts").get(),
    db.ref("profils").get(),
    db.ref("postit/moderation").get(),
  ]);
  const moderation = moderationSnap.exists() ? moderationSnap.val() : {};
  const posts = postsSnap.exists() ? postsSnap.val() : {};
  const profils = profilsSnap.exists() ? profilsSnap.val() : {};

  let postCount = 0;
  Object.entries(posts).forEach(([id, post]) => {
    if (!post || !post.posterId) return;
    const mod = moderation[post.posterId] || {};
    if (mod.suspended === true || mod.banned === true) return;
    urls.push({ loc: `${SITE}/p/${id}`, lastmod: isoDate(post.createdAt) });
    postCount += 1;
  });

  let profileCount = 0;
  Object.entries(profils).forEach(([uid, profile]) => {
    if (!profile || !profile.pseudo) return;
    const mod = moderation[uid] || {};
    if (mod.suspended === true || mod.banned === true) return;
    urls.push({ loc: `${SITE}/@${profile.pseudo}` });
    profileCount += 1;
  });

  fs.writeFileSync(path.join(BUILD, "sitemap.xml"), sitemapXml(urls));
  console.log(
    `Sitemap generated: ${urls.length} URLs (${postCount} posts, ${profileCount} profiles).`
  );
};

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Sitemap generation failed:", err);
    process.exit(1);
  });
