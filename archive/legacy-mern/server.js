const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const app = express();
const { authSocket, socketServer } = require("./socketServer");
const posts = require("./routes/posts");
const users = require("./routes/users");
const comments = require("./routes/comments");
const messages = require("./routes/messages");

dotenv.config();

// Optional Firebase Admin init (for /api/public/* endpoints)
try {
  const admin = require("firebase-admin");
  if (!admin.apps.length) {
    const saPath =
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      path.join(__dirname, "admin", "serviceAccount.json");
    if (fs.existsSync(saPath)) {
      admin.initializeApp({
        credential: admin.credential.cert(require(path.resolve(saPath))),
        databaseURL:
          process.env.FIREBASE_DATABASE_URL ||
          "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app",
      });
      console.log("Firebase Admin initialized for server.js");
    } else {
      console.warn("Firebase Admin not initialized: service account not found at", saPath);
    }
  }
} catch (e) {
  console.warn("Firebase Admin not available:", e && e.message);
}

const DEFAULT_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:3001",
  "https://post-it-heroku.herokuapp.com",
];
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const corsOrigins = allowedOrigins.length > 0 ? allowedOrigins : DEFAULT_ORIGINS;

const httpServer = require("http").createServer(app);
const io = require("socket.io")(httpServer, {
  cors: {
    origin: corsOrigins,
    methods: ["GET", "POST"],
  },
});

io.use(authSocket);
io.on("connection", (socket) => socketServer(socket));

mongoose.connect(
  process.env.MONGODB_URI || process.env.MONGO_URI,
  { useNewUrlParser: true, useUnifiedTopology: true },
  (err) => {
    if (err) {
      console.error("MongoDB connection error:", err.message);
      return;
    }
    console.log("MongoDB connected");
  }
);

httpServer.listen(process.env.PORT || 4000, () => {
  console.log("Listening");
});

app.disable("x-powered-by");
app.set("trust proxy", 1);

// Baseline security headers (no extra dependency needed).
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains"
  );
  next();
});

// Lightweight in-memory rate limit for the API: 300 requests / minute / IP.
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 300;
const rateHits = new Map();
app.use("/api", (req, res, next) => {
  const now = Date.now();
  const key = req.ip || "unknown";
  const entry = rateHits.get(key);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    rateHits.set(key, { start: now, count: 1 });
    return next();
  }
  entry.count += 1;
  if (entry.count > RATE_MAX) {
    res.setHeader(
      "Retry-After",
      Math.ceil((RATE_WINDOW_MS - (now - entry.start)) / 1000)
    );
    return res.status(429).json({ error: "Too many requests" });
  }
  return next();
});
const ratePrune = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateHits) {
    if (now - entry.start > RATE_WINDOW_MS) rateHits.delete(key);
  }
}, RATE_WINDOW_MS);
if (ratePrune.unref) ratePrune.unref();

app.use(express.json({ limit: "256kb" }));
app.use(
  cors({
    origin: corsOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    maxAge: 600,
  })
);
app.use("/api/posts", posts);
app.use("/api/users", users);
app.use("/api/comments", comments);
app.use("/api/messages", messages);

app.get("/api/public/health", (req, res) => res.json({ ok: true, service: "server.js" }));
app.get("/api/public/user/:username", async (req, res) => {
  try {
    const admin = require("firebase-admin");
    if (!admin.apps.length) return res.status(503).json({ error: "Firebase Admin not configured" });
    const raw = String(req.params.username || "").toLowerCase().trim();
    if (!raw || raw.length > 40) return res.status(400).json({ error: "Invalid username" });
    const db = admin.database();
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
  } catch (e) {
    console.error("public/user error:", e && e.message);
    res.status(500).json({ error: "Server error" });
  }
});

app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

if (process.env.NODE_ENV == "production") {
  app.use(express.static(path.join(__dirname, "/client/build")));

  app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "client/build", "index.html"));
  });
}

// Central error handler: never leak stack traces to clients.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && (err.type === "entity.parse.failed" || err instanceof SyntaxError)) {
    return res.status(400).json({ error: "Invalid JSON body" });
  }
  console.error("API error:", err && err.message);
  return res
    .status(err && err.status ? err.status : 500)
    .json({ error: "Server error" });
});
