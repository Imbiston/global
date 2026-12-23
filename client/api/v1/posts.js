// Public read-only API: GET /api/v1/posts[?id=…][&limit=20]
// Only public fields, and the database rules still apply to every read
// (private profiles, blocks, moderation…). No key needed for public data.

const rateLimit = require("../_lib/rateLimit");
const { siteUrl, getJson, setCommonHeaders } = require("../_lib/site");

const allowCors = (res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
};

const toPublicPost = (id, post, SITE) => ({
  id,
  url: `${SITE}/p/${id}`,
  author: post.posterPseudo || "unknown",
  content: post.content || "",
  createdAt: post.createdAt || 0,
  edited: post.edited === true,
  counts: {
    likes: post.likeCount || 0,
    comments: post.commentCount || 0,
    reposts: post.repostCount || 0,
    views: post.viewCount || 0,
  },
});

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
  const id = searchParams.get("id");
  const max = Math.min(
    50,
    Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20)
  );

  try {
    if (id) {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
        res.status(400).json({ error: "Invalid id" });
        return;
      }
      const post = await getJson("postit/posts/" + encodeURIComponent(id));
      if (!post) {
        res.status(404).json({ error: "Post not found" });
        return;
      }
      res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
      res.status(200).json(toPublicPost(id, post, SITE));
      return;
    }

    const index = (await getJson("postit/postIndex")) || {};
    const ids = Object.entries(index)
      .sort((a, b) => ((b[1] && b[1].createdAt) || 0) - ((a[1] && a[1].createdAt) || 0))
      .slice(0, max)
      .map(([postId]) => postId);
    const posts = await Promise.all(
      ids.map(async (postId) => {
        const post = await getJson("postit/posts/" + postId);
        return post ? toPublicPost(postId, post, SITE) : null;
      })
    );
    const data = posts.filter(Boolean);
    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
    res.status(200).json({ data, count: data.length });
  } catch (e) {
    res.status(503).json({ error: "Service temporarily unavailable" });
  }
};
