// Shared "trending posts" computation: the 3 posts with the most
// engagement (likes, comments, reposts, views) of the day, or of the month
// when the day is too quiet. Used to flag posts in the feed.

import { getAllPosts } from "../api/posts";

const TTL = 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const MONTH = 30 * DAY;

let cache = { ids: [], time: 0 };

const engagement = (post) =>
  (post.likeCount || 0) * 3 +
  (post.commentCount || 0) * 2 +
  (post.repostCount || 0) * 3 +
  (post.viewCount || 0) * 0.2;

const postId = (post) => post._id || post.id;

const rank = (posts, since, limit) =>
  [...posts]
    .filter((post) => Date.now() - (post.createdAt || 0) <= since)
    .map((post) => ({ post, score: engagement(post) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => postId(entry.post));

export const computeTopPostIds = (posts, limit = 3) => {
  // Today's most engaging posts first…
  const today = rank(posts, DAY, limit);
  if (today.length >= limit) return today;
  // …completed with the month when there are not enough yet.
  const month = rank(posts, MONTH, limit);
  return [...new Set([...today, ...month])].slice(0, limit);
};

export const getTopPostIds = async () => {
  if (cache.ids.length && Date.now() - cache.time < TTL) return cache.ids;
  try {
    const posts = await getAllPosts();
    const ids = computeTopPostIds(posts);
    cache = { ids, time: Date.now() };
    return ids;
  } catch (e) {
    return cache.ids;
  }
};

export const isTrendingPost = (id, ids) => !!id && (ids || []).includes(id);

// --- Weekly highlight -------------------------------------------------------
// The post of the week that deserves a bit more attention: an original post
// (not a repost) that introduces terms nobody used before, or that is simply
// unique. Purely computed from the existing posts.

const WEEK = 7 * DAY;
const HIGHLIGHT_TTL = 5 * 60 * 1000;
let highlightCache = { id: null, time: 0 };

const STOPWORDS = new Set(
  "the and for are with this that from have has was were will would could should about into over after before your yours their theirs what when where which while been being does doing done make made many much some such only also very just like get got".split(
    " "
  )
);

const termsOf = (text) => {
  const value = String(text || "").toLowerCase();
  const tags = value.match(/#[\p{L}\p{N}_]+/gu) || [];
  const words = value
    .replace(/#[\p{L}\p{N}_]+/gu, " ")
    .split(/[^\p{L}\p{N}_]+/u)
    .filter((word) => word.length > 4 && !STOPWORDS.has(word));
  return [...new Set([...tags, ...words])];
};

export const computeWeeklyHighlightId = (posts) => {
  const now = Date.now();
  const list = posts || [];
  const isRecent = (post) => now - (post.createdAt || 0) <= WEEK;

  // For each term: how many times it appears in the last week vs before.
  const termCounts = new Map();
  list.forEach((post) => {
    const recent = isRecent(post);
    termsOf(post.content).forEach((term) => {
      const entry = termCounts.get(term) || { old: 0, recent: 0 };
      if (recent) entry.recent += 1;
      else entry.old += 1;
      termCounts.set(term, entry);
    });
  });

  const candidates = list.filter(
    (post) =>
      isRecent(post) &&
      !post.repostOf &&
      String(post.content || "").trim().length > 20
  );
  if (!candidates.length) return null;

  let best = null;
  candidates.forEach((post) => {
    const terms = termsOf(post.content);
    // Terms that only exist this week: a new trend.
    const brandNew = terms.filter((term) => {
      const entry = termCounts.get(term);
      return entry && entry.old === 0 && entry.recent <= 3;
    }).length;
    const normalized = String(post.content || "").trim().toLowerCase();
    const unique = !list.some(
      (other) =>
        other !== post &&
        String(other.content || "").trim().toLowerCase() === normalized
    );
    const score =
      brandNew * 5 +
      (unique ? 3 : 0) +
      Math.min(terms.length, 15) * 0.3 +
      Math.min(engagement(post), 60) * 0.15;
    if (!best || score > best.score) best = { id: postId(post), score };
  });

  return best ? best.id : null;
};

export const getWeeklyHighlightId = async () => {
  if (highlightCache.id && Date.now() - highlightCache.time < HIGHLIGHT_TTL) {
    return highlightCache.id;
  }
  try {
    const posts = await getAllPosts();
    const id = computeWeeklyHighlightId(posts);
    highlightCache = { id, time: Date.now() };
    return id;
  } catch (e) {
    return highlightCache.id;
  }
};
