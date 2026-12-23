import { ref, get } from "firebase/database";
import { db } from "../firebase";
import { GRE_CONFIG } from "../engine/config";

const P = "postit";
const MAX_COMMENT_ENTRIES = 40;
const MAX_SEED_USERS = 15;
const SEED_CHAT_LIMIT = 6;
const SEED_FOLLOWING_LIMIT = 8;
const SEED_FOLLOWER_LIMIT = 4;
const FRIENDS_OF_FRIENDS_LIMIT = 25;
const PROFILE_LOOKUP_LIMIT = 20;
const USER_CONTENT_POST_LIMIT = 20;
const CANDIDATE_POST_LIMIT = 30;

const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "your", "all", "can",
  "had", "her", "was", "one", "our", "out", "day", "get", "has", "him",
  "his", "how", "its", "may", "new", "now", "old", "see", "two", "who",
  "did", "got", "let", "put", "say", "she", "too", "use", "with", "this",
  "that", "from", "they", "them", "then", "than", "when", "what", "which",
  "will", "would", "there", "their", "about", "into", "more", "some", "any",
  "http", "https", "www", "com", "le", "la", "les", "de", "des", "du",
  "un", "une", "et", "est", "sont", "pour", "dans", "avec", "sur", "au",
  "aux", "ce", "cette", "ces", "son", "sa", "ses", "ne", "se", "plus",
  "ou", "si", "il", "elle", "on", "je", "tu", "nous", "vous", "mais",
  "donc", "car", "que", "qui", "quoi", "ca", "y", "a", "en", "d", "l",
]);

const normalizeText = (text = "") =>
  String(text)
    .normalize("NFD")
    .replace(/[^ -~]/g, "")
    .toLowerCase();

const tokenize = (text = "") => {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  return normalized
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length >= 3 && !STOPWORDS.has(term));
};

const buildVector = (entries = [], idf = null) => {
  const vector = new Map();

  entries.forEach(({ text, weight = 1, title = false }) => {
    const counts = new Map();
    tokenize(text).forEach((term) => {
      counts.set(term, (counts.get(term) || 0) + 1);
    });

    counts.forEach((count, term) => {
      const capped = Math.min(count, 3);
      const idfWeight = idf ? idf.get(term) || 1 : 1;
      const termWeight = capped * weight * (title ? 3 : 1) * idfWeight;
      vector.set(term, (vector.get(term) || 0) + termWeight);
    });
  });

  let norm = 0;
  vector.forEach((weight) => {
    norm += weight * weight;
  });

  return { vector, norm: Math.sqrt(norm) || 1 };
};

const normalizeMap = (map) => {
  let norm = 0;
  map.forEach((weight) => {
    norm += weight * weight;
  });
  norm = Math.sqrt(norm) || 1;

  const normalized = new Map();
  map.forEach((weight, term) => {
    normalized.set(term, weight / norm);
  });
  return normalized;
};

const computeIdf = (allPosts) => {
  const documentFrequency = new Map();
  let documents = 0;

  (allPosts || []).forEach((post) => {
    const terms = new Set([
      ...tokenize(post ? post.title : ""),
      ...tokenize(post ? post.content : ""),
    ]);
    if (terms.size === 0) return;
    documents += 1;
    terms.forEach((term) => {
      documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1);
    });
  });

  const idf = new Map();
  const total = Math.max(1, documents);
  documentFrequency.forEach((frequency, term) => {
    idf.set(term, Math.log((total + 1) / (frequency + 1)) + 1);
  });
  return idf;
};

const addVectorToKeywords = (keywords, vectorEntry, weight) => {
  vectorEntry.vector.forEach((termWeight, term) => {
    keywords.set(
      term,
      (keywords.get(term) || 0) + weight * (termWeight / vectorEntry.norm)
    );
  });
};

const buildPostVector = (post, idf = null) =>
  buildVector(
    [
      { text: post ? post.content : "" },
      { text: post ? post.title : "", title: true },
    ],
    idf
  );

const getPosterId = (post) => {
  if (!post) return null;
  if (post.posterId) return post.posterId;
  if (post.poster) return post.poster._id || post.poster.userId || null;
  return null;
};

const addAuthorWeight = (authorWeights, posterId, amount) => {
  if (!posterId) return;
  authorWeights.set(
    posterId,
    Math.max(0, Math.min(40, (authorWeights.get(posterId) || 0) + amount))
  );
};

const dotMaps = (a, b) => {
  let score = 0;
  a.forEach((weight, term) => {
    const other = b.get(term);
    if (other) score += weight * other;
  });
  return score;
};

const cosineWithVector = (keywords, vector, norm) => {
  let score = 0;
  vector.forEach((weight, term) => {
    const keywordWeight = keywords.get(term);
    if (keywordWeight) score += keywordWeight * (weight / norm);
  });
  return score;
};

const chatParticipants = (chatId, userId) =>
  String(chatId || "")
    .split("_")
    .filter((part) => part && part !== userId);

const buildContext = async (userId, allPosts) => {
  const postById = new Map();
  (allPosts || []).forEach((post) => {
    if (post && post.id) postById.set(post.id, post);
  });
  const idf = computeIdf(allPosts);

  const [
    likesSnap,
    commentEntriesSnap,
    followsSnap,
    followersSnap,
    profileSnap,
    chatsSnap,
    viewsSnap,
    certSnap,
    savedSnap,
    repostsSnap,
  ] = await Promise.all([
    get(ref(db, `${P}/userPostLikes/${userId}`)),
    get(ref(db, `${P}/userPostComments/${userId}`)),
    get(ref(db, `${P}/follows/${userId}`)),
    get(ref(db, `${P}/followers/${userId}`)),
    get(ref(db, `profils/${userId}`)),
    get(ref(db, `${P}/userChats/${userId}`)),
    get(ref(db, `${P}/userPostViews/${userId}`)),
    get(ref(db, "certifications")),
    get(ref(db, `${P}/savedPosts/${userId}`)),
    get(ref(db, `${P}/userReposts/${userId}`)),
  ]);

  const keywords = new Map();
  const authorWeights = new Map();
  const following = new Set();
  const followers = new Set();
  const chatPartners = new Map();
  const seenPosts = new Set();
  const profile = profileSnap.exists() ? profileSnap.val() : {};

  if (profile.bio) {
    addVectorToKeywords(keywords, buildVector([{ text: profile.bio }], idf), 4);
  }

  // Topics chosen during the setup: a strong, explicit interest signal.
  if (profile.interests) {
    const topics = String(profile.interests).replace(/,/g, " ");
    addVectorToKeywords(keywords, buildVector([{ text: topics }], idf), 6);
  }

  if (likesSnap.exists()) {
    likesSnap.forEach((child) => {
      const post = postById.get(child.key);
      if (!post) return;
      addVectorToKeywords(keywords, buildPostVector(post, idf), 6);
      addAuthorWeight(authorWeights, getPosterId(post), 8);
    });
  }

  // Saved posts and reposts are strong explicit interest signals.
  if (savedSnap.exists()) {
    savedSnap.forEach((child) => {
      const post = postById.get(child.key);
      if (!post) return;
      addVectorToKeywords(keywords, buildPostVector(post, idf), 5);
      addAuthorWeight(authorWeights, getPosterId(post), 5);
    });
  }

  if (repostsSnap.exists()) {
    repostsSnap.forEach((child) => {
      const post = postById.get(child.key);
      if (!post) return;
      addVectorToKeywords(keywords, buildPostVector(post, idf), 4);
      addAuthorWeight(authorWeights, getPosterId(post), 4);
    });
  }

  // Recent searches reveal intent too (stored locally by the search page).
  try {
    const searches =
      JSON.parse(localStorage.getItem("Global:recentSearches")) || [];
    searches.slice(0, 8).forEach((term) => {
      if (typeof term !== "string" || !term.trim()) return;
      addVectorToKeywords(
        keywords,
        buildVector([{ text: term, title: true }], idf),
        3
      );
    });
  } catch (e) {
    // Search history is optional.
  }

  const commentEntries = [];
  if (commentEntriesSnap.exists()) {
    commentEntriesSnap.forEach((child) => {
      commentEntries.push({ commentId: child.key, ...child.val() });
    });
  }

  commentEntries.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  await Promise.all(
    commentEntries.slice(0, MAX_COMMENT_ENTRIES).map(async (entry) => {
      if (!entry.postId || !entry.commentId) return;

      const snap = await get(
        ref(db, `${P}/postComments/${entry.postId}/${entry.commentId}`)
      );
      if (!snap.exists()) return;

      const comment = snap.val();
      addVectorToKeywords(keywords, buildVector([{ text: comment.content }], idf), 3);

      const post = postById.get(entry.postId);
      if (post) {
        addVectorToKeywords(
          keywords,
          buildVector([{ text: post.title, title: true }], idf),
          1.5
        );
        addAuthorWeight(authorWeights, getPosterId(post), 2);
      }
    })
  );

  if (followsSnap.exists()) {
    followsSnap.forEach((child) => {
      following.add(child.key);
      addAuthorWeight(authorWeights, child.key, 5);
    });
  }

  if (followersSnap.exists()) {
    followersSnap.forEach((child) => {
      followers.add(child.key);
    });
  }

  // Certified authors get a ranking boost: gold "verified" accounts
  // (public figures, admins) surface the most, blue "plus" next.
  if (certSnap.exists()) {
    certSnap.forEach((child) => {
      const value = child.val();
      const tier =
        value === true ? "plus" : value && value.tier ? value.tier : null;
      if (tier === "verified") {
        addAuthorWeight(authorWeights, child.key, 15);
      } else if (tier === "plus") {
        addAuthorWeight(authorWeights, child.key, 8);
      }
    });
  }

  if (chatsSnap.exists()) {
    chatsSnap.forEach((child) => {
      const lastMessageAt = (child.val() && child.val().lastMessageAt) || 0;
      chatParticipants(child.key, userId).forEach((uid) => {
        chatPartners.set(uid, Math.max(chatPartners.get(uid) || 0, lastMessageAt));
      });
    });
  }

  chatPartners.forEach((lastMessageAt, uid) => {
    const recencyBoost = lastMessageAt
      ? Math.max(2, 8 - (Date.now() - lastMessageAt) / 86400000)
      : 4;
    addAuthorWeight(authorWeights, uid, recencyBoost);
  });

  // View history: posts the user spent the most time on are strong
  // interest signals — recommend more content like them.
  if (viewsSnap.exists()) {
    const viewed = [];
    viewsSnap.forEach((child) => {
      viewed.push({ postId: child.key, ...(child.val() || {}) });
    });

    // Everything already seen is penalized later, so the feed keeps
    // surfacing fresh content instead of repeating itself.
    viewed.forEach(({ postId }) => seenPosts.add(postId));

    // A quick scroll-away is a negative signal: dampen that topic/author.
    viewed
      .filter((v) => (v.dwellMs || 0) < 2000)
      .slice(0, 20)
      .forEach(({ postId }) => {
        const post = postById.get(postId);
        if (!post) return;
        addVectorToKeywords(keywords, buildPostVector(post, idf), -0.5);
        addAuthorWeight(authorWeights, getPosterId(post), -1);
      });

    viewed
      .sort((a, b) => (b.dwellMs || 0) - (a.dwellMs || 0))
      .slice(0, 30)
      .forEach(({ postId, dwellMs }) => {
        const post = postById.get(postId);
        if (!post) return;

        // ~8s of reading ~= 1 point of interest, capped at 12
        const weight = Math.min(12, 0.5 + (dwellMs || 0) / 8000);
        addVectorToKeywords(keywords, buildPostVector(post, idf), weight);
        addAuthorWeight(authorWeights, getPosterId(post), Math.min(10, weight));
      });
  }

  const seeds = [];
  const seedUserIds = new Set();
  const seenSeeds = new Set();
  const addSeed = (id, source) => {
    if (!id || id === userId || seenSeeds.has(id)) return;
    if (seeds.length >= MAX_SEED_USERS) return;
    seenSeeds.add(id);
    seedUserIds.add(id);
    seeds.push({ id, source });
  };

  [...chatPartners.keys()].slice(0, SEED_CHAT_LIMIT).forEach((id) =>
    addSeed(id, "chat")
  );
  [...following].slice(0, SEED_FOLLOWING_LIMIT).forEach((id) =>
    addSeed(id, "follow")
  );
  [...followers].slice(0, SEED_FOLLOWER_LIMIT).forEach((id) =>
    addSeed(id, "follower")
  );

  const socialLikes = new Map();
  const seedBoost = { chat: 4, follow: 3, follower: 2 };

  await Promise.all(
    seeds.map(async ({ id, source }) => {
      const snap = await get(ref(db, `${P}/userPostLikes/${id}`));
      if (!snap.exists()) return;

      snap.forEach((child) => {
        const post = postById.get(child.key);
        if (!post) return;

        socialLikes.set(
          child.key,
          Math.min(40, (socialLikes.get(child.key) || 0) + seedBoost[source])
        );
        addAuthorWeight(authorWeights, getPosterId(post), 1);
      });
    })
  );

  return {
    userId,
    keywords: normalizeMap(keywords),
    authorWeights,
    following,
    followers,
    chatPartners,
    seedUserIds,
    socialLikes,
    profile,
    seenPosts,
    idf,
  };
};

const scorePost = (post, ctx) => {
  // Weights come from the GRE configuration (engine/config.js).
  const W = GRE_CONFIG.weights;
  const { vector, norm } = buildPostVector(post, ctx.idf);
  const keywordScore = cosineWithVector(ctx.keywords, vector, norm) * W.topic;

  const posterId = getPosterId(post);
  const authorScore = posterId ? ctx.authorWeights.get(posterId) || 0 : 0;
  const followedBoost = posterId && ctx.following.has(posterId) ? W.social : 0;
  const socialLikeScore =
    Math.min(25, ctx.socialLikes.get(post.id) || 0) * W.socialLikes;

  const likeCount = post.likeCount || 0;
  const commentCount = post.commentCount || 0;
  const viewCount = post.viewCount || 0;
  const engagement =
    (Math.min(likeCount, 50) * 0.5 +
      Math.min(commentCount, 50) * 0.5 +
      Math.min(viewCount, 300) * 0.05) *
    W.engagement;

  const ageMs = Math.max(0, Date.now() - (post.createdAt || 0));
  const ageDays = ageMs / 86400000;
  const ageHours = Math.max(1, ageMs / 3600000);

  // TikTok-style freshness: strong exponential decay, plus an engagement
  // velocity so fast-rising posts beat old-but-popular ones.
  const recency = W.freshness * Math.exp(-ageDays / 3);
  const velocity =
    Math.min(
      18,
      (likeCount * 2 + commentCount * 3 + viewCount * 0.2) /
        Math.pow(ageHours, 0.8)
    ) * W.velocity;

  // Your own posts must stay visible after a reload (they used to be
  // buried at the bottom of the feed by a huge penalty). A fresh post gets
  // a boost that fades with age.
  const ownBoost =
    posterId === ctx.userId ? Math.max(0, W.own - ageDays * 30) : 0;
  const seenPenalty =
    post.id && ctx.seenPosts && ctx.seenPosts.has(post.id)
      ? Math.abs(W.seen)
      : 0;

  return (
    keywordScore +
    authorScore +
    followedBoost +
    socialLikeScore +
    engagement +
    recency +
    velocity +
    ownBoost -
    seenPenalty
  );
};

// The recommendation context costs dozens of Firebase reads; cache it
// briefly per user so feed pagination and sidebar suggestions don't
// recompute it on every call.
const CONTEXT_TTL = 60 * 1000;
const contextCache = new Map();

const getContext = async (userId, allPosts) => {
  const cached = contextCache.get(userId);
  if (cached && Date.now() - cached.time < CONTEXT_TTL) {
    return cached.ctx;
  }
  const ctx = await buildContext(userId, allPosts);
  contextCache.set(userId, { ctx, time: Date.now() });
  if (contextCache.size > 50) {
    const oldest = contextCache.keys().next().value;
    contextCache.delete(oldest);
  }
  return ctx;
};

export const rankPostsForUser = async (posts, userId, allPosts) => {
  const list = posts || [];
  if (!userId) {
    return [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  const ctx = await getContext(userId, allPosts || list);
  const scored = [...list]
    .map((post) => ({ post, score: scorePost(post, ctx) }))
    .sort(
      (a, b) =>
        b.score - a.score || (b.post.createdAt || 0) - (a.post.createdAt || 0)
    );

  // Author diversity: avoid a run of posts from the same account so the
  // feed keeps mixing creators (TikTok-style variety).
  const authorCounts = new Map();
  const result = [];
  const remaining = [...scored];
  while (remaining.length) {
    const window = Math.min(remaining.length, 12);
    let bestIndex = 0;
    let bestAdjusted = -Infinity;
    for (let i = 0; i < window; i++) {
      const entry = remaining[i];
      const author = getPosterId(entry.post) || "anon";
      const repeats = authorCounts.get(author) || 0;
      const adjusted = entry.score - repeats * 15;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIndex = i;
      }
    }
    const [chosen] = remaining.splice(bestIndex, 1);
    const author = getPosterId(chosen.post) || "anon";
    authorCounts.set(author, (authorCounts.get(author) || 0) + 1);
    result.push(chosen.post);
  }
  return result;
};

const getPosterStats = (allPosts) => {
  const stats = new Map();
  (allPosts || []).forEach((post) => {
    const posterId = getPosterId(post);
    if (!posterId) return;
    if (!stats.has(posterId)) stats.set(posterId, []);
    stats.get(posterId).push(post);
  });
  return stats;
};

const getCandidateStats = (posts) => {
  let lastActivity = 0;
  let engagement = 0;

  posts.forEach((post) => {
    lastActivity = Math.max(lastActivity, post.createdAt || 0);
    engagement +=
      Math.min(post.likeCount || 0, 20) + Math.min(post.commentCount || 0, 20);
  });

  return { lastActivity, engagement, count: posts.length };
};

const activityScore = (stats) => {
  const ageDays = stats.lastActivity
    ? Math.max(0, (Date.now() - stats.lastActivity) / 86400000)
    : 999;
  const recency = stats.lastActivity ? Math.max(0, 10 - ageDays) : 0;
  return (
    recency +
    Math.min(stats.count, 30) * 0.4 +
    Math.min(stats.engagement, 100) * 0.2
  );
};

const recentPosts = (posts, limit) =>
  [...posts]
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, limit);

const buildUserContentVector = (posts, idf = null) => {
  const acc = new Map();
  recentPosts(posts, USER_CONTENT_POST_LIMIT).forEach((post) => {
    const { vector, norm } = buildPostVector(post, idf);
    vector.forEach((weight, term) => {
      acc.set(term, (acc.get(term) || 0) + weight / norm);
    });
  });
  return normalizeMap(acc);
};

const socialTasteScore = (posts, socialLikes) => {
  let score = 0;
  recentPosts(posts, CANDIDATE_POST_LIMIT).forEach((post) => {
    score += socialLikes.get(post.id) || 0;
  });
  return Math.min(40, score);
};

const getSecondDegreeFollows = async (followingIds) => {
  const secondDegree = new Set();
  await Promise.all(
    followingIds.map(async (followId) => {
      const snap = await get(ref(db, `${P}/follows/${followId}`));
      if (snap.exists()) {
        snap.forEach((child) => {
          secondDegree.add(child.key);
        });
      }
    })
  );
  return secondDegree;
};

const candidateId = (candidate) =>
  candidate && (candidate._id || candidate.userId || candidate.id);

const isRecentlyActive = (profile) => {
  if (profile && profile.status === "online") return true;
  const lastSeen = profile && profile.lastSeen;
  return !!lastSeen && Date.now() - lastSeen < 7 * 86400000;
};

const chatBoostScore = (lastMessageAt) => {
  if (!lastMessageAt) return 4;
  const ageDays = Math.max(0, (Date.now() - lastMessageAt) / 86400000);
  return Math.max(2, 8 - ageDays);
};

export const rankUsersForUser = async (candidates, userId, allPosts) => {
  const list = candidates || [];
  const posterStats = getPosterStats(allPosts || []);

  const scored = list.map((candidate) => {
    const id = candidateId(candidate);
    const stats = getCandidateStats(posterStats.get(id) || []);
    return { candidate, id, stats, score: activityScore(stats) };
  });

  if (!userId) {
    return scored
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.candidate);
  }

  const ctx = await getContext(userId, allPosts || []);
  const secondDegree = await getSecondDegreeFollows(
    [...ctx.following].slice(0, FRIENDS_OF_FRIENDS_LIMIT)
  );

  const eligible = [];
  scored.forEach((entry) => {
    if (!entry.id || entry.id === userId) return;
    if (ctx.following.has(entry.id)) return;

    const candidatePosts = posterStats.get(entry.id) || [];
    const contentVector = buildUserContentVector(candidatePosts, ctx.idf);
    const contentScore = dotMaps(ctx.keywords, contentVector) * 100;
    const tasteScore = socialTasteScore(candidatePosts, ctx.socialLikes);
    const authorAffinity = Math.min(25, ctx.authorWeights.get(entry.id) || 0);

    let socialScore = 0;
    if (ctx.followers.has(entry.id)) socialScore += 15;
    if (secondDegree.has(entry.id)) socialScore += 10;
    if (ctx.chatPartners.has(entry.id)) {
      socialScore += chatBoostScore(ctx.chatPartners.get(entry.id));
    }

    entry.score =
      contentScore +
      tasteScore +
      activityScore(entry.stats) +
      socialScore +
      authorAffinity +
      Math.random() * 3;
    eligible.push(entry);
  });

  eligible.sort((a, b) => b.score - a.score);
  const top = eligible.slice(0, PROFILE_LOOKUP_LIMIT);
  const boostScores = new Map();

  await Promise.all(
    top.map(async (entry) => {
      const [profileSnap, followersSnap, followsSnap] = await Promise.all([
        get(ref(db, `profils/${entry.id}`)),
        get(ref(db, `${P}/followers/${entry.id}`)),
        get(ref(db, `${P}/follows/${entry.id}`)),
      ]);

      let boost = 0;

      if (profileSnap.exists()) {
        const profile = profileSnap.val();
        const vectorEntry = buildVector(
          [
            { text: profile.bio },
            { text: profile.pseudo || profile.wouaffId, title: true },
          ],
          ctx.idf
        );

        boost +=
          cosineWithVector(ctx.keywords, vectorEntry.vector, vectorEntry.norm) *
            60;
        if (isRecentlyActive(profile)) {
          boost += 6;
        } else if (
          profile.lastSeen &&
          Date.now() - profile.lastSeen > 30 * 86400000
        ) {
          // Stale accounts are less worth suggesting.
          boost -= 5;
        }
      }

      const overlapsSeed = (uid) =>
        ctx.seedUserIds.has(uid) ||
        secondDegree.has(uid) ||
        ctx.chatPartners.has(uid);

      if (followersSnap.exists()) {
        let overlap = 0;
        followersSnap.forEach((child) => {
          if (overlapsSeed(child.key)) overlap += 1;
        });
        boost += Math.min(20, overlap) * 2;
      }

      if (followsSnap.exists()) {
        let overlap = 0;
        followsSnap.forEach((child) => {
          if (overlapsSeed(child.key)) overlap += 1;
        });
        boost += Math.min(15, overlap) * 1.5;
      }

      boostScores.set(entry.id, boost);
    })
  );

  eligible.forEach((entry) => {
    entry.score += boostScores.get(entry.id) || 0;
  });

  return eligible
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.candidate);
};
