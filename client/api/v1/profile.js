// Public read-only API: GET /api/v1/profile?username=biston
// Public profile fields only. A private profile exposes its pseudo and avatar
// (like the app), never its bio, location or website.

const rateLimit = require("../_lib/rateLimit");
const { siteUrl, getJson, setCommonHeaders } = require("../_lib/site");

const allowCors = (res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
};

module.exports = async (req, res) => {
  setCommonHeaders(res);
  allowCors(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const limit = rateLimit(req, 60);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter || 60));
    res.status(429).json({ error: "Too many requests" });
    return;
  }

  const SITE = siteUrl();
  const { searchParams } = new URL(req.url, SITE);
  const username = String(searchParams.get("username") || "")
    .replace(/^@/, "")
    .toLowerCase();

  if (!/^[a-z0-9][a-z0-9._]{2,29}$/.test(username)) {
    res.status(400).json({ error: "Invalid username" });
    return;
  }

  try {
    const key = "@" + username.replace(/\./g, "%2E");
    const uid = await getJson("wouaffIds/" + encodeURIComponent(key));
    if (!uid) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    const profile = await getJson("profils/" + uid);
    if (!profile || !profile.pseudo) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    const privateProfile =
      profile.privacy && profile.privacy.privateProfile === true;
    const mod = (await getJson("postit/moderation/" + uid)) || {};
    if (mod.suspended === true || mod.banned === true) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    // Only public, non sensitive fields - never email, contact email,
    // privacy settings or staff flags.
    const data = {
      username: profile.pseudo,
      url: `${SITE}/@${profile.pseudo}`,
      avatarUrl:
        typeof profile.avatarUrl === "string" ? profile.avatarUrl : "",
      bannerUrl: privateProfile
        ? ""
        : typeof profile.bannerUrl === "string"
        ? profile.bannerUrl
        : "",
      bio: privateProfile ? "" : profile.bio || "",
      city: privateProfile ? "" : profile.city || "",
      country: privateProfile ? "" : profile.country || "",
      website: privateProfile ? "" : profile.website || "",
      createdAt: profile.createdAt || 0,
      private: privateProfile,
    };

    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
    res.status(200).json(data);
  } catch (e) {
    res.status(503).json({ error: "Service temporarily unavailable" });
  }
};
