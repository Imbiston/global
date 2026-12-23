// Public read-only API: GET /api/v1/stats
// Aggregated numbers only - never a pseudo, a uid or any identity.
//   { members, online, posts, generatedAt, partial }
//
// "online" is computed from the public status/lastSeen of the profiles,
// sampled up to MAX_PROFILES members (a growing network would need a
// presence index instead). A member who hides their activity is not counted.

const rateLimit = require("../_lib/rateLimit");
const { getJson, setCommonHeaders } = require("../_lib/site");

const MAX_PROFILES = 200;
const ONLINE_WINDOW_MS = 5 * 60 * 1000;

module.exports = async (req, res) => {
  setCommonHeaders(res);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const limit = rateLimit(req, 30);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter || 60));
    res.status(429).json({ error: "Too many requests" });
    return;
  }

  try {
    const [ids, postIndex] = await Promise.all([
      getJson("wouaffIds"),
      getJson("postit/postIndex"),
    ]);

    const memberEntries = Object.entries(ids || {}).filter(
      ([key, uid]) => key.startsWith("@") && uid
    );
    const members = memberEntries.length;
    const sample = memberEntries.slice(0, MAX_PROFILES);
    const profiles = await Promise.all(
      sample.map(([, uid]) =>
        getJson("profils/" + uid).catch(() => null)
      )
    );

    const now = Date.now();
    const online = profiles.filter(
      (profile) =>
        profile &&
        profile.status === "online" &&
        (!profile.privacy || profile.privacy.showActivity !== false) &&
        (!profile.lastSeen || now - Number(profile.lastSeen) < ONLINE_WINDOW_MS)
    ).length;

    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=120");
    res.status(200).json({
      members,
      online,
      posts: Object.keys(postIndex || {}).length,
      generatedAt: now,
      // True when "online" is an estimate on a sample of the members.
      partial: members > MAX_PROFILES,
    });
  } catch (e) {
    res.status(503).json({ error: "Service temporarily unavailable" });
  }
};
