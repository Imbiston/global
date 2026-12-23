// Public read-only API: GET /api/v1/posts
//   id=<postId>        one post
//   limit=20           page size (1-50)
//   offset=0           page offset
//   sort=recent|oldest|likes|views|comments|reposts
//   author=<pseudo>    only this author
//   q=<text>           text search (author + content)
//   since=<ms>         createdAt >= since
//   until=<ms>         createdAt <= until
//   hasMedia=true|false
// Only public fields, and the database rules still apply to every read
// (private profiles, blocks, moderation…). No key needed for public data.

const rateLimit = require("../_lib/rateLimit");
const { siteUrl, getJson, setCommonHeaders } = require("../_lib/site");

const MAX_SCAN = 200;
const SORTS = ["recent", "oldest", "likes", "views", "comments", "reposts"];
const MEDIA_RE = /!\[[^\]]*\]\([^)]*\)/;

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

const toInt = (value, fallback = 0) => {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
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
  const id = searchParams.get("id");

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

    const max = Math.min(50, Math.max(1, toInt(searchParams.get("limit"), 20)));
    const offset = Math.min(1000, Math.max(0, toInt(searchParams.get("offset"), 0)));
    const requestedSort = String(searchParams.get("sort") || "recent").toLowerCase();
    const sortBy = SORTS.includes(requestedSort) ? requestedSort : "recent";
    const author = String(searchParams.get("author") || "")
      .replace(/^@/, "")
      .toLowerCase();
    const q = String(searchParams.get("q") || "").trim().toLowerCase();
    const since = toInt(searchParams.get("since"), 0);
    const until = toInt(searchParams.get("until"), 0);
    const hasMedia = searchParams.get("hasMedia");

    const index = (await getJson("postit/postIndex")) || {};
    let entries = Object.entries(index).sort(
      (a, b) => ((b[1] && b[1].createdAt) || 0) - ((a[1] && a[1].createdAt) || 0)
    );

    if (author) {
      const uid = await getJson(
        "wouaffIds/" + encodeURIComponent("@" + author.replace(/\./g, "%2E"))
      );
      if (!uid) {
        res.status(200).json({ data: [], count: 0, sort: sortBy, offset });
        return;
      }
      entries = entries.filter(([, value]) => value && value.posterId === uid);
    }
    if (since) {
      entries = entries.filter(
        ([, value]) => ((value && value.createdAt) || 0) >= since
      );
    }
    if (until) {
      entries = entries.filter(
        ([, value]) => ((value && value.createdAt) || 0) <= until
      );
    }

    // Chronological sorts can slice the index directly; the others need the
    // post bodies, so a bounded window is scanned.
    const chronological = sortBy === "recent" || sortBy === "oldest";
    const needed = chronological
      ? offset + max
      : Math.min(MAX_SCAN, Math.max(100, (offset + max) * 5));
    const window = entries.slice(0, needed);

    const posts = (
      await Promise.all(
        window.map(async ([postId]) => {
          const post = await getJson("postit/posts/" + postId);
          return post ? toPublicPost(postId, post, SITE) : null;
        })
      )
    ).filter(Boolean);

    let filtered = posts;
    if (q) {
      filtered = filtered.filter((post) =>
        (post.author + " " + post.content).toLowerCase().includes(q)
      );
    }
    if (hasMedia === "true") {
      filtered = filtered.filter((post) => MEDIA_RE.test(post.content));
    } else if (hasMedia === "false") {
      filtered = filtered.filter((post) => !MEDIA_RE.test(post.content));
    }

    if (sortBy === "oldest") {
      filtered.sort((a, b) => a.createdAt - b.createdAt);
    } else if (sortBy === "likes") {
      filtered.sort((a, b) => b.counts.likes - a.counts.likes);
    } else if (sortBy === "views") {
      filtered.sort((a, b) => b.counts.views - a.counts.views);
    } else if (sortBy === "comments") {
      filtered.sort((a, b) => b.counts.comments - a.counts.comments);
    } else if (sortBy === "reposts") {
      filtered.sort((a, b) => b.counts.reposts - a.counts.reposts);
    }

    const data = filtered.slice(offset, offset + max);
    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
    res.status(200).json({
      data,
      count: data.length,
      sort: sortBy,
      offset,
      scanned: posts.length,
    });
  } catch (e) {
    res.status(503).json({ error: "Service temporarily unavailable" });
  }
};
