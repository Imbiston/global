// GRE - trend detection.
// A trend is not just a total count: we look at the recent volume, its
// acceleration, how many different authors post it, how persistent it is,
// and we flag suspicious spikes.

import { GRE_CONFIG } from "./config";

const DAY_MS = 24 * 60 * 60 * 1000;

const termsOf = (text) => {
  const value = String(text || "").toLowerCase();
  const tags = value.match(/#[\p{L}\p{N}_]+/gu) || [];
  return [...new Set(tags.map((tag) => tag.replace(/^#/, "")))];
};

// posts: [{ content, posterId|posterPseudo, createdAt }]
// Returns [{ term, total, last24h, previous24h, velocity, authors, days,
//            score, status: "emerging"|"rising"|"stable"|"falling", anomaly }]
export const detectTrends = (
  posts,
  {
    now = Date.now(),
    windowDays = GRE_CONFIG.trends.windowDays,
    minAuthors = GRE_CONFIG.trends.minAuthors,
  } = {}
) => {
  const since = now - windowDays * DAY_MS;
  const buckets = new Map(); // term -> { times: [], authors: Set, days: Set }

  (posts || []).forEach((post) => {
    const at = Number(post.createdAt) || 0;
    if (at < since) return;
    const author = post.posterId || post.posterPseudo || "anon";
    termsOf(post.content).forEach((term) => {
      const entry =
        buckets.get(term) || { times: [], authors: new Set(), days: new Set() };
      entry.times.push(at);
      entry.authors.add(author);
      entry.days.add(Math.floor(at / DAY_MS));
      buckets.set(term, entry);
    });
  });

  const trends = [];
  buckets.forEach((entry, term) => {
    const total = entry.times.length;
    if (total < 2) return;
    const last24h = entry.times.filter((at) => now - at <= DAY_MS).length;
    const previous24h = entry.times.filter(
      (at) => now - at > DAY_MS && now - at <= 2 * DAY_MS
    ).length;
    const authors = entry.authors.size;
    const days = entry.days.size;
    // Smoothed velocity: a brand-new term starts at (last + 1).
    const velocity = (last24h + 1) / (previous24h + 1);

    let status = "stable";
    if (previous24h === 0 && last24h >= 2) status = "emerging";
    else if (velocity >= GRE_CONFIG.trends.risingVelocity) status = "rising";
    else if (velocity <= GRE_CONFIG.trends.fallingVelocity) status = "falling";

    // Suspicious spike: lots of posts by almost nobody, or a huge jump.
    const anomaly =
      total / Math.max(1, authors) >= GRE_CONFIG.trends.anomalyPostsPerAuthor ||
      (velocity > GRE_CONFIG.trends.anomalyVelocity && authors < 2);

    const score = anomaly
      ? 0
      : Math.log(1 + total) *
        velocity *
        Math.log(1 + authors) *
        (1 + days / windowDays);

    trends.push({
      term,
      total,
      last24h,
      previous24h,
      velocity,
      authors,
      days,
      score,
      status,
      anomaly,
      // A trend needs a minimum of distinct authors to be shown.
      reliable: authors >= minAuthors && !anomaly,
    });
  });

  return trends.sort((a, b) => b.score - a.score);
};
