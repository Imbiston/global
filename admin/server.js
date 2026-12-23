// Local-only admin server for Global.
// Runs on your PC (127.0.0.1) with the Firebase Admin SDK.
//
// Setup:
//   1. Firebase Console > Project settings > Service accounts > Generate key
//   2. Save it as admin/serviceAccount.json (never commit it)
//   3. node admin/server.js  ->  http://127.0.0.1:5050
const fs = require("fs");
const path = require("path");
const express = require("express");
const { initializeApp, cert } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
const { getAuth } = require("firebase-admin/auth");
const { getMessaging } = require("firebase-admin/messaging");

const OFFICIAL_UID = "go4lqjbzYNatYMv5AISH4CcqQcQ2";
const P = "postit";
const PORT = process.env.ADMIN_PORT || 5050;
const KEY_PATH =
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  path.join(__dirname, "serviceAccount.json");

if (!fs.existsSync(KEY_PATH)) {
  console.error(
    `Missing service account key at ${KEY_PATH}.\n` +
      "Download it from Firebase Console > Project settings > Service accounts."
  );
  process.exit(1);
}

initializeApp({
  credential: cert(require(path.resolve(KEY_PATH))),
  databaseURL:
    "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app",
});

const db = getDatabase();
const app = express();
app.disable("x-powered-by");

// Never cache admin responses and lock the panel down.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.use(express.json({ limit: "256kb" }));

// Reject cross-origin API calls (CSRF) and, when ADMIN_TOKEN is set,
// require the matching header. The panel is also bound to 127.0.0.1.
const ADMIN_ORIGINS = new Set([
  `http://127.0.0.1:${PORT}`,
  `http://localhost:${PORT}`,
]);
const PUBLIC_ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
]);
app.use("/api", (req, res, next) => {
  const origin = req.get("origin");
  if (origin) {
    if (req.path.startsWith("/public")) {
      if (!PUBLIC_ALLOWED_ORIGINS.has(origin) && !ADMIN_ORIGINS.has(origin)) {
        return res.status(403).json({ error: "Forbidden origin" });
      }
    } else if (!ADMIN_ORIGINS.has(origin)) {
      return res.status(403).json({ error: "Forbidden origin" });
    }
  }
  if (!req.path.startsWith("/public")) {
    const token = process.env.ADMIN_TOKEN;
    if (token && req.get("x-admin-token") !== token) {
      return res.status(401).json({ error: "Unauthorized" });
    }
  }
  return next();
});

// RTDB keys only: refuse anything that could escape the intended path.
const KEY_RE = /^[A-Za-z0-9_:@.\-]+$/;
const safeKey = (value) => {
  const key = String(value ?? "");
  if (!KEY_RE.test(key)) {
    const err = new Error("Invalid identifier");
    err.status = 400;
    throw err;
  }
  return key;
};

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) =>
    res.status(err.status || 500).json({ error: err.message })
  );

// Public read API (no auth) - basic profile lookup
app.get(
  "/api/public/health",
  wrap(async (req, res) => {
    res.json({ ok: true, service: "global-admin-api" });
  })
);

app.get(
  "/api/public/user/:username",
  wrap(async (req, res) => {
    const raw = String(req.params.username || "").toLowerCase().trim();
    if (!raw || raw.length > 40) return res.status(400).json({ error: "Invalid username" });
    const uidSnap = await db.ref(`wouaffIds/${raw}`).get();
    if (!uidSnap.exists()) return res.status(404).json({ error: "User not found" });
    const uid = uidSnap.val();
    const profileSnap = await db.ref(`profils/${uid}`).get();
    const p = profileSnap.exists() ? profileSnap.val() : {};
    res.json({
      uid,
      username: p.pseudo || raw,
      avatarUrl: p.avatarUrl || "",
      bannerUrl: p.bannerUrl || "",
      bannerColor: p.bannerColor || "#1976d2",
      bio: p.bio || "",
    });
  })
);

// Global state used by the panel.
app.get(
  "/api/state",
  wrap(async (req, res) => {
    const [profilesSnap, reportsSnap, bansSnap] = await Promise.all([
      db.ref("profils").get(),
      db.ref(`${P}/postReports`).get(),
      db.ref(`${P}/bans`).get(),
    ]);
    const profiles = [];
    profilesSnap.forEach((c) =>
      profiles.push({ uid: c.key, ...(c.val() || {}) })
    );
    const reports = [];
    reportsSnap.forEach((post) =>
      post.forEach((r) =>
        reports.push({ postId: post.key, reporterUid: r.key, ...(r.val() || {}) })
      )
    );
    const bans = bansSnap.exists() ? bansSnap.val() : {};
    res.json({ profiles, reports, bans, officialUid: OFFICIAL_UID });
  })
);

// Ban/unban: disables the Firebase Auth account, revokes its sessions and
// records the ban server-side (real effect, not a UI-only flag).
app.post(
  "/api/ban",
  wrap(async (req, res) => {
    const { ban } = req.body || {};
    const uid =
      req.body && req.body.uid ? safeKey(req.body.uid) : null;
    if (!uid) return res.status(400).json({ error: "uid required" });
    if (ban) {
      await getAuth().updateUser(uid, { disabled: true }).catch(() => {});
      await getAuth().revokeRefreshTokens(uid).catch(() => {});
      await db.ref(`${P}/bans/${uid}`).set({ at: Date.now() });
    } else {
      await getAuth().updateUser(uid, { disabled: false }).catch(() => {});
      await db.ref(`${P}/bans/${uid}`).remove();
    }
    res.json({ ok: true });
  })
);

// Delete a post (and its reports).
app.delete(
  "/api/posts/:id",
  wrap(async (req, res) => {
    const id = safeKey(req.params.id);
    await db.ref(`${P}/posts/${id}`).remove();
    await db.ref(`${P}/postReports/${id}`).remove();
    res.json({ ok: true });
  })
);

// Dismiss one report.
app.delete(
  "/api/reports/:postId/:uid",
  wrap(async (req, res) => {
    const postId = safeKey(req.params.postId);
    const reportUid = safeKey(req.params.uid);
    await db.ref(`${P}/postReports/${postId}/${reportUid}`).remove();
    res.json({ ok: true });
  })
);

// Edit the official Global profile.
app.post(
  "/api/global/profile",
  wrap(async (req, res) => {
    const body = req.body || {};
    const cleanText = (value, max) =>
      typeof value === "string" ? value.trim().slice(0, max) : undefined;
    const cleanUrl = (value) => {
      if (typeof value !== "string") return undefined;
      const url = value.trim();
      if (!url) return "";
      return /^https?:\/\//i.test(url) ? url.slice(0, 2000) : undefined;
    };

    const updates = {};
    const pseudo = cleanText(body.pseudo, 40);
    if (pseudo) updates.pseudo = pseudo.toLowerCase();
    const avatarUrl = cleanUrl(body.avatarUrl);
    if (avatarUrl !== undefined) updates.avatarUrl = avatarUrl;
    const bannerUrl = cleanUrl(body.bannerUrl);
    if (bannerUrl !== undefined) updates.bannerUrl = bannerUrl;
    const color =
      typeof body.bannerColor === "string" ? body.bannerColor.trim() : "";
    if (/^#[0-9a-fA-F]{3,8}$/.test(color)) updates.bannerColor = color;
    const bio = cleanText(body.bio, 500);
    if (bio !== undefined) updates.bio = bio;

    if (Object.keys(updates).length) {
      await db.ref(`profils/${OFFICIAL_UID}`).update(updates);
    }
    res.json({ ok: true, updates });
  })
);

// Publish a post as the official Global account.
app.post(
  "/api/global/post",
  wrap(async (req, res) => {
    const content = String((req.body || {}).content || "")
      .trim()
      .slice(0, 20000);
    if (!content) return res.status(400).json({ error: "content required" });
    const ref = db.ref(`${P}/posts`).push();
    await ref.set({
      title: "",
      content,
      posterId: OFFICIAL_UID,
      posterPseudo: "global",
      likeCount: 0,
      commentCount: 0,
      edited: false,
      createdAt: Date.now(),
      likePreview: [],
    });
    res.json({ ok: true, id: ref.key });
  })
);

// Test sender for web push (works while this local panel is running).
app.post(
  "/api/push/test",
  wrap(async (req, res) => {
    const title = String((req.body || {}).title || "Global").slice(0, 100);
    const body = String((req.body || {}).body || "Test notification").slice(
      0,
      300
    );

    const snap = await db.ref(`${P}/pushTokens`).get();
    if (!snap.exists()) {
      return res.status(400).json({ error: "No push tokens registered" });
    }
    const tokens = [];
    snap.forEach((userTokens) => {
      userTokens.forEach((token) => tokens.push(token.key));
    });
    if (!tokens.length) {
      return res.status(400).json({ error: "No push tokens registered" });
    }

    const response = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title, body },
      data: { url: "/notifications" },
    });
    res.json({
      ok: true,
      success: response.successCount,
      failure: response.failureCount,
    });
  })
);

const PAGE = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"/>
<title>Global admin (local)</title>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<style>
  :root { color-scheme: dark; }
  body { margin:0; font-family: system-ui, sans-serif; background:#0d1117; color:#e6e8eb; }
  header { padding:14px 20px; border-bottom:1px solid #26303a; font-weight:700; }
  main { display:flex; align-items:stretch; min-height:calc(100vh - 52px); }
  aside { width:240px; flex-shrink:0; border-right:1px solid #26303a; padding:12px; display:flex; flex-direction:column; gap:6px; }
  aside button { text-align:left; background:transparent; border-color:transparent; }
  aside button.active { background:#1976d2; border-color:#1976d2; }
  #panel { flex:1; min-width:0; padding:20px; }
  h2 { margin:0 0 10px; font-size:15px; }
  input, textarea, button { font: inherit; border-radius:10px; border:1px solid #33404d; background:#141b23; color:inherit; padding:8px 10px; }
  textarea { width:100%; min-height:70px; box-sizing:border-box; }
  button { cursor:pointer; background:#1976d2; border-color:#1976d2; }
  button.secondary { background:transparent; border-color:#33404d; }
  button.danger { background:#c62828; border-color:#c62828; }
  .row { display:flex; gap:8px; align-items:center; padding:6px 0; border-bottom:1px solid #1c252e; }
  .row span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; }
  .muted { color:#93a0ac; font-size:12px; }
  @media (max-width: 800px) {
    main { flex-direction:column; }
    aside { width:auto; flex-direction:row; overflow-x:auto; border-right:0; border-bottom:1px solid #26303a; }
  }
</style></head><body>
<header>Global admin - local only</header>
<main>
  <aside id="cats">
    <button class="active" onclick="selectCat('global', this)">Profil Global</button>
    <button onclick="selectCat('reports', this)">Signalements</button>
    <button onclick="selectCat('users', this)">Comptes</button>
  </aside>
  <section id="panel">
    <div id="cat-global" class="pane">
    <h2>Profil Global</h2>
    <input id="gp-pseudo" placeholder="pseudo"/>
    <input id="gp-avatar" placeholder="avatar URL"/>
    <input id="gp-banner" placeholder="banner URL"/>
    <input id="gp-color" placeholder="banner color (#hex)"/>
    <textarea id="gp-bio" placeholder="bio"></textarea>
    <button onclick="saveGlobalProfile()">Enregistrer</button>
    <h2 style="margin-top:16px">Poster en tant que Global</h2>
    <textarea id="gp-post" placeholder="Contenu du post"></textarea>
    <button onclick="postAsGlobal()">Publier</button>
    </div>
    <div id="cat-reports" class="pane" hidden>
    <h2>Signalements <span id="report-count" class="muted"></span></h2>
    <div id="reports"></div>
    </div>
    <div id="cat-users" class="pane" hidden>
    <h2>Comptes <span id="user-count" class="muted"></span></h2>
    <input id="user-filter" placeholder="filtrer par pseudo" oninput="renderUsers()"/>
    <div id="users" style="max-height:420px; overflow:auto"></div>
    <h2 style="margin-top:16px">Push test</h2>
    <input id="push-title" placeholder="Titre" value="Global"/>
    <input id="push-body" placeholder="Message" value="Test notification"/>
    <button onclick="sendTestPush()">Envoyer un push test</button>
    <p id="push-result" class="muted"></p>
    </div>
  </section>
</main>
<script>
let state = { profiles: [], reports: [], bans: {} };
const api = async (url, options = {}) => {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem("adminToken");
  if (token) headers["x-admin-token"] = token;
  let res = await fetch(url, { headers, ...options });
  if (res.status === 401) {
    const entered = prompt("Admin token");
    if (entered) {
      localStorage.setItem("adminToken", entered);
      headers["x-admin-token"] = entered;
      res = await fetch(url, { headers, ...options });
    }
  }
  return res.json();
};
const el = (id) => document.getElementById(id);
const safeId = (s) => String(s ?? "").replace(/[^a-zA-Z0-9_:@.\-]/g, "");

async function load() {
  state = await api("/api/state");
  const official = state.profiles.find(p => p.uid === state.officialUid);
  if (official) {
    el("gp-pseudo").value = official.pseudo || "";
    el("gp-avatar").value = official.avatarUrl || "";
    el("gp-banner").value = official.bannerUrl || "";
    el("gp-color").value = official.bannerColor || "";
    el("gp-bio").value = official.bio || "";
  }
  renderReports();
  renderUsers();
}

function renderReports() {
  el("report-count").textContent = "(" + state.reports.length + ")";
  const root = el("reports");
  root.textContent = "";
  if (!state.reports.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Aucun signalement.";
    root.appendChild(empty);
    return;
  }
  state.reports.forEach((r) => {
    const row = document.createElement("div");
    row.className = "row";
    const span = document.createElement("span");
    span.textContent = "@" + (r.reporter || r.reporterUid || "?") + " a signalé " + (r.postId || "");
    const del = document.createElement("button");
    del.className = "secondary";
    del.textContent = "Suppr. post";
    del.onclick = () => deletePost(safeId(r.postId));
    const dismissBtn = document.createElement("button");
    dismissBtn.className = "secondary";
    dismissBtn.textContent = "Ignorer";
    dismissBtn.onclick = () => dismiss(safeId(r.postId), safeId(r.reporterUid));
    row.append(span, del, dismissBtn);
    root.appendChild(row);
  });
}

function renderUsers() {
  const q = (el("user-filter").value || "").toLowerCase();
  const list = state.profiles.filter(p => (p.pseudo || "").toLowerCase().includes(q));
  el("user-count").textContent = "(" + state.profiles.length + ")";
  const root = el("users");
  root.textContent = "";
  if (!list.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Aucun compte.";
    root.appendChild(empty);
    return;
  }
  list.forEach((p) => {
    const banned = !!state.bans[p.uid];
    const row = document.createElement("div");
    row.className = "row";
    const span = document.createElement("span");
    span.textContent = "@" + (p.pseudo || p.uid || "?") + (banned ? " (banni)" : "");
    if (banned) span.style.color = "#ef9a9a";
    const btn = document.createElement("button");
    btn.className = banned ? "secondary" : "danger";
    btn.textContent = banned ? "Débannir" : "Bannir";
    btn.onclick = () => toggleBan(safeId(p.uid), !banned);
    row.append(span, btn);
    root.appendChild(row);
  });
}
async function toggleBan(uid, ban) { await api("/api/ban", { method: "POST", body: JSON.stringify({ uid, ban }) }); load(); }
async function deletePost(id) { if (confirm("Supprimer ce post ?")) { await api("/api/posts/" + id, { method: "DELETE" }); load(); } }
async function dismiss(postId, uid) { await api("/api/reports/" + postId + "/" + uid, { method: "DELETE" }); load(); }
async function sendTestPush() {
  const out = el("push-result");
  out.textContent = "Envoi...";
  try {
    const r = await api("/api/push/test", {
      method: "POST",
      body: JSON.stringify({
        title: el("push-title").value,
        body: el("push-body").value,
      }),
    });
    out.textContent = r.error
      ? "Erreur: " + r.error
      : "Envoyé: " + r.success + " ok, " + r.failure + " échec(s)";
  } catch (e) {
    out.textContent = "Erreur: " + e.message;
  }
}
async function saveGlobalProfile() {
  await api("/api/global/profile", { method: "POST", body: JSON.stringify({
    pseudo: el("gp-pseudo").value, avatarUrl: el("gp-avatar").value,
    bannerUrl: el("gp-banner").value, bannerColor: el("gp-color").value, bio: el("gp-bio").value,
  })});
  load();
}
async function postAsGlobal() {
  const content = el("gp-post").value.trim();
  if (!content) return;
  await api("/api/global/post", { method: "POST", body: JSON.stringify({ content }) });
  el("gp-post").value = "";
  alert("Post publié.");
}
function selectCat(cat, btn) {
  document.querySelectorAll(".pane").forEach((p) => (p.hidden = true));
  const pane = document.getElementById("cat-" + cat);
  if (pane) pane.hidden = false;
  document.querySelectorAll("aside button").forEach((b) =>
    b.classList.toggle("active", b === btn)
  );
}
load();
</script></body></html>`;

app.get("/", (req, res) => res.type("html").send(PAGE));

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Admin panel: http://127.0.0.1:${PORT}`);
});
