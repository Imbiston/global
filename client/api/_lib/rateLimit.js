// Best-effort rate limit for the serverless functions (per IP, per instance).
// Serverless instances do not share memory, so it is a first line of defence,
// not a global quota. No key, no external service.

const WINDOW_MS = 60 * 1000;
const MAX_ENTRIES = 5000;
const buckets = new Map();
let lastPrune = 0;

// On Vercel, x-real-ip is set by the edge and cannot be forged by the visitor;
// x-forwarded-for is only a fallback for other hosts.
const clientIp = (req) => {
  const headers = req.headers || {};
  const real = headers["x-real-ip"];
  if (real && typeof real === "string") return real.trim().slice(0, 64);
  const forwarded = headers["x-forwarded-for"];
  if (forwarded) return String(forwarded).split(",")[0].trim().slice(0, 64);
  return (
    (req.socket && req.socket.remoteAddress) ||
    (req.connection && req.connection.remoteAddress) ||
    "unknown"
  );
};

// Forgets old entries so the map never grows forever.
const prune = (now) => {
  if (now - lastPrune < WINDOW_MS) return;
  lastPrune = now;
  for (const [key, entry] of buckets) {
    if (now - entry.start > WINDOW_MS) buckets.delete(key);
  }
  // Hard cap in case of a flood of distinct IPs: evict the oldest buckets.
  if (buckets.size > MAX_ENTRIES) {
    const excess = buckets.size - MAX_ENTRIES;
    const oldest = [...buckets.entries()]
      .sort((a, b) => a[1].start - b[1].start)
      .slice(0, excess);
    oldest.forEach(([key]) => buckets.delete(key));
  }
};

module.exports = (req, limit = 60) => {
  const ip = clientIp(req);
  const now = Date.now();
  prune(now);

  const entry = buckets.get(ip);
  if (!entry || now - entry.start > WINDOW_MS) {
    buckets.set(ip, { start: now, count: 1 });
    return { allowed: true };
  }
  entry.count += 1;
  if (entry.count > limit) {
    return {
      allowed: false,
      retryAfter: Math.ceil((entry.start + WINDOW_MS - now) / 1000),
    };
  }
  return { allowed: true };
};
