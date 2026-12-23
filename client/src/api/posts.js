import {
  ref,
  get,
  set,
  push,
  remove,
  update,
  increment,
} from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn, filter, isStaff } from "../helpers/authHelper";
import {
  getModerationStatus,
  isHiddenAccount,
} from "../helpers/moderation";
import { getPrivateUids } from "../helpers/privateIndex";
import { getBlockedUids, getMutedUids } from "../helpers/blocks";
import { rankPostsForUser } from "./recommendations";
import {
  getRecommendationFeedback,
  hiddenPostIds,
} from "../engine/feedback";
import { hitRateLimit, rateLimitError } from "../helpers/rateLimit";
import { deleteImagesInText } from "./images";

const extractHashtags = (text) => {
  if (!text) return [];
  const matches = String(text).toLowerCase().match(/#[\p{L}\p{N}_]+/gu) || [];
  const tags = matches
    .map((m) => m.replace(/^#/, "").replace(/[.,!?;:)}\]]+$/g, ""))
    .filter(Boolean);
  return [...new Set(tags)];
};

const PAGE_SIZE = 10;
const USER_LIKES_PAGE_SIZE = 10;

const P = "postit";

// The pseudo stored on posts/comments must match the live profile (the
// database rules enforce it). The session copy can be stale after a rename
// made on another device, so read the current value.
const freshPseudo = async (user) => {
  const uid = user && (user.userId || user._id);
  if (!uid) return (user && user.username) || "";
  try {
    const snap = await get(ref(db, `profils/${uid}/pseudo`));
    return snap.exists() ? snap.val() : user.username || "";
  } catch (e) {
    return user.username || "";
  }
};

const currentUser = () => isLoggedIn();

// RTDB stores arrays as objects with numeric keys — normalize back to arrays
const toArray = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.values(value);
  return [];
};

const postToJSON = (id, raw) => {
  const rawTitle = (raw.title || "").trim();
  const rawContent = raw.content || "";
  // Titles no longer exist: fold legacy titles into the description.
  const content =
    rawTitle && !raw.repostOf && !rawContent.startsWith(rawTitle)
      ? `${rawTitle}\n\n${rawContent}`.trim()
      : rawContent;

  return {
    _id: id,
    title: "",
    content,
    posterId: raw.posterId,
    poster: {
      _id: raw.posterId || "",
      userId: raw.posterId || "",
      username: raw.posterPseudo || "unknown",
    },
    likeCount: raw.likeCount || 0,
    commentCount: raw.commentCount || 0,
    viewCount: raw.viewCount || 0,
    edited: !!raw.edited,
    createdAt: raw.createdAt || 0,
    likePreview: toArray(raw.likePreview),
    repostOf: raw.repostOf || null,
    repostCount: raw.repostCount || 0,
    // Optional fields that must survive the DB -> UI conversion.
    poll: raw.poll || null,
    image: raw.image || "",
    hashtags: toArray(raw.hashtags),
  };
};

// Short-lived cache: the feed re-fetches the full post list on every
// page/sort/mode change. All post mutations go through this module and
// invalidate the cache, so staleness is limited to the TTL.
const ALL_POSTS_TTL = 60 * 1000;
let allPostsCache = null;
let allPostsCacheTime = 0;

const invalidatePostsCache = () => {
  allPostsCache = null;
};

const getAllPosts = async () => {
  if (allPostsCache && Date.now() - allPostsCacheTime < ALL_POSTS_TTL) {
    return allPostsCache;
  }

  const posts = [];
  let loaded = false;
  // IDs come from the public postIndex; each post is then read on its own
  // so database rules can hide private accounts' / blocked users' posts.
  const indexSnap = await get(ref(db, P + "/postIndex")).catch(() => null);
  if (indexSnap) {
    loaded = true;
    const ids = [];
    indexSnap.forEach((child) => {
      ids.push(child.key);
    });
    const snaps = await Promise.all(
      ids.map((id) =>
        get(ref(db, `${P}/posts/${id}`)).catch(() => null)
      )
    );
    snaps.forEach((snap) => {
      if (snap && snap.exists()) {
        posts.push({ id: snap.key, ...snap.val() });
      }
    });
  } else {
    // While the index is being migrated (or rules not deployed yet).
    const snap = await get(ref(db, P + "/posts")).catch(() => null);
    if (snap && snap.exists()) {
      loaded = true;
      snap.forEach((child) => {
        posts.push({ id: child.key, ...child.val() });
      });
    }
  }
  // Never cache a failed read: an empty cached list would hide every post
  // for the whole TTL (0 posts on profiles, empty feed).
  if (loaded) {
    allPostsCache = posts;
    allPostsCacheTime = Date.now();
  }
  return posts;
};

const getRawPost = async (postId) => {
  const snap = await get(ref(db, P + "/posts/" + postId));
  return snap.exists() ? { id: postId, ...snap.val() } : null;
};

// Like state is derived from postLikes/{postId} — the source of truth —
// so the count can never drift from the actual likes stored in Firebase.
const likeStateForPost = async (postId, uid) => {
  const snap = await get(ref(db, `${P}/postLikes/${postId}`));
  const likes = [];

  if (snap.exists()) {
    snap.forEach((child) => {
      likes.push({
        _id: child.key,
        username: child.val().pseudo,
        createdAt: child.val().createdAt || 0,
      });
    });
  }

  likes.sort((a, b) => b.createdAt - a.createdAt);

  return {
    liked: !!uid && likes.some((like) => like._id === uid),
    likeCount: likes.length,
    likePreview: likes.slice(0, 3).map(({ _id, username }) => ({
      _id,
      username,
    })),
  };
};

const applyLiked = async (posts, uid) => {
  await Promise.all(
    posts.map(async (post) => {
      const state = await likeStateForPost(post._id, uid);
      post.liked = state.liked;
      post.likeCount = state.likeCount;
      post.likePreview = state.likePreview;
    })
  );
  return posts;
};

// One read marks every post the current user already reposted.
const applyReposts = async (posts, uid) => {
  if (!uid || !posts.length) return posts;

  const snap = await get(ref(db, `${P}/userReposts/${uid}`));
  const repostedIds = new Set();
  if (snap.exists()) {
    snap.forEach((child) => {
      repostedIds.add(child.key);
    });
  }

  posts.forEach((post) => {
    post.reposted = repostedIds.has(post._id);
  });
  return posts;
};

const sortPosts = (posts, sortBy) => {
  const sorted = [...posts];
  switch (sortBy) {
    case "createdAt":
      sorted.sort((a, b) => a.createdAt - b.createdAt);
      break;
    case "-likeCount":
      sorted.sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0));
      break;
    case "-commentCount":
      sorted.sort((a, b) => (b.commentCount || 0) - (a.commentCount || 0));
      break;
    case "-viewCount":
      sorted.sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
      break;
    case "viewCount":
      sorted.sort((a, b) => (a.viewCount || 0) - (b.viewCount || 0));
      break;
    case "-createdAt":
    default:
      sorted.sort((a, b) => b.createdAt - a.createdAt);
  }
  return sorted;
};

const paginate = (items, page) =>
  items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

// Private-account gate: a private member's posts — and reposts of those
// posts — are only shown to the member, their followers and staff.
const buildVisibilityGate = async (viewer) => {
  const [privateUids, blocked, muted] = await Promise.all([
    getPrivateUids(),
    getBlockedUids(),
    getMutedUids().catch(() => new Set()),
  ]);
  const privateIds = Object.keys(privateUids || {}).filter(
    (uid) => privateUids[uid]
  );

  const viewerUid = viewer && (viewer.userId || viewer._id);
  const allowed = new Set();
  if (viewerUid) {
    allowed.add(viewerUid);
    try {
      const followsSnap = await get(ref(db, `${P}/follows/${viewerUid}`));
      if (followsSnap.exists()) {
        followsSnap.forEach((child) => {
          allowed.add(child.key);
        });
      }
    } catch (err) {
      console.log(err);
    }
    if (await isStaff(viewerUid)) {
      privateIds.forEach((uid) => allowed.add(uid));
    }
  }

  return { privateIds: new Set(privateIds), allowed, blocked, muted };
};

const canSeeAuthor = (gate, uid) => {
  if (!gate) return true;
  if (gate.blocked && gate.blocked.has(uid)) return false;
  if (gate.muted && gate.muted.has(uid)) return false;
  return !gate.privateIds.has(uid) || gate.allowed.has(uid);
};

const filterVisiblePosts = (posts, gate, byId) => {
  if (!gate) return posts;
  return posts.filter((post) => {
    if (post.posterId) {
      if (gate.blocked && gate.blocked.has(post.posterId)) return false;
      if (gate.muted && gate.muted.has(post.posterId)) return false;
    }
    if (!canSeeAuthor(gate, post.posterId)) return false;
    const originalId = post.repostOf && post.repostOf.postId;
    if (!originalId) return true;
    const original = byId && byId.get(originalId);
    return !original || canSeeAuthor(gate, original.posterId);
  });
};

const getPosts = async (token, query) => {
  try {
    let {
      page = 1,
      sortBy = "-createdAt",
      author,
      authorId,
      search,
      following,
      recommended,
    } = query || {};
    page = parseInt(page) || 1;

    const user = currentUser();

    const allPosts = await getAllPosts();
    const gate = await buildVisibilityGate(user);
    const byId = new Map(allPosts.map((post) => [post.id, post]));
    let posts = filterVisiblePosts(allPosts, gate, byId);

    // Explicit negative feedback ("not interested"…) hides posts.
    if (user && user.userId) {
      const feedback = await getRecommendationFeedback(user.userId);
      const hidden = new Set(hiddenPostIds(feedback));
      if (hidden.size) {
        posts = posts.filter((post) => !hidden.has(post.id));
      }
    }

    if (following && user) {
      const followsSnap = await get(ref(db, P + "/follows/" + user.userId));
      const followedIds = new Set();
      if (followsSnap.exists()) {
        followsSnap.forEach((child) => {
          followedIds.add(child.key);
        });
      }
      // Your own posts always stay in your following feed.
      posts = posts.filter(
        (post) =>
          followedIds.has(post.posterId) || post.posterId === user.userId
      );
    }

    if (authorId) {
      posts = posts.filter((post) => post.posterId === authorId);
    } else if (author) {
      const needle = String(author).toLowerCase();
      posts = posts.filter(
        (post) => String(post.posterPseudo || "").toLowerCase() === needle
      );
    }

    if (search) {
      const needle = search.toLowerCase();
      posts = posts.filter((post) =>
        ((post.title || "") + " " + (post.content || ""))
          .toLowerCase()
          .includes(needle)
      );
    }

    const count = posts.length;

    if (recommended && user) {
      posts = await rankPostsForUser(posts, user.userId, allPosts);
    } else {
      posts = sortPosts(posts, sortBy);
    }

    posts = paginate(posts, page).map((p) => postToJSON(p.id, p));

    await Promise.all([
      applyLiked(posts, user && user.userId),
      applyReposts(posts, user && user.userId),
    ]);

    return { data: posts, count };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getPost = async (postId, token) => {
  try {
    const raw = await getRawPost(postId);

    if (!raw) {
      return { error: "Post does not exist" };
    }

    const user = currentUser();

    const allPosts = await getAllPosts();
    const gate = await buildVisibilityGate(user);
    const byId = new Map(allPosts.map((p) => [p.id, p]));
    if (!filterVisiblePosts([raw], gate, byId).length) {
      return { error: "This post is not available" };
    }

    const post = postToJSON(raw.id, raw);

    const state = await likeStateForPost(postId, user && user.userId);
    post.liked = state.liked;
    post.likeCount = state.likeCount;
    post.likePreview = state.likePreview;

    if (user && user.userId) {
      const repostSnap = await get(
        ref(db, `${P}/userReposts/${user.userId}/${postId}`)
      );
      post.reposted = repostSnap.exists();
    }

    return post;
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getUserLikedPosts = async (likerId, token, query) => {
  try {
    let { page = 1, sortBy = "-createdAt" } = query || {};
    page = parseInt(page) || 1;

    const user = currentUser();

    const snap = await get(ref(db, P + "/userPostLikes/" + likerId));
    const likedEntries = [];

    if (snap.exists()) {
      snap.forEach((child) => {
        likedEntries.push({
          postId: child.key,
          likedAt: child.val().createdAt || 0,
        });
      });
    }

    likedEntries.sort((a, b) => b.likedAt - a.likedAt);

    const count = likedEntries.length;
    const pageEntries = likedEntries.slice(
      (page - 1) * PAGE_SIZE,
      page * PAGE_SIZE
    );

    const posts = await Promise.all(
      pageEntries.map(async (entry) => {
        const raw = await getRawPost(entry.postId);
        return raw ? postToJSON(raw.id, raw) : null;
      })
    );
    const validPosts = posts.filter(Boolean);

    const allPosts = await getAllPosts();
    const gate = await buildVisibilityGate(user);
    if (gate && gate.privateIds.has(likerId) && !gate.allowed.has(likerId)) {
      // Liking a private account's activity is private too.
      return { data: [], count: 0 };
    }
    const byId = new Map(allPosts.map((p) => [p.id, p]));
    const visiblePosts = filterVisiblePosts(validPosts, gate, byId);

    await applyLiked(visiblePosts, user && user.userId);

    return { data: visiblePosts, count };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const createPost = async (post, user) => {
  try {
    const rl = hitRateLimit("createPost", 15, 60 * 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    const { content, poll } = post;

    if (!content || !content.trim()) {
      return { error: "Post content is required" };
    }

    const cleanContent = filter.clean(content);

    // Optional poll: the post text is the question.
    let cleanPoll = null;
    if (poll && Array.isArray(poll.options)) {
      const options = {};
      poll.options
        .map((option) => String(option || "").trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 4)
        .forEach((label, index) => {
          options["o" + (index + 1)] = label;
        });
      if (Object.keys(options).length >= 2) {
        cleanPoll = { options, votes: {}, createdAt: Date.now() };
      }
    }

    const newPostRef = push(ref(db, P + "/posts"));
    const now = Date.now();
    const hashtags = extractHashtags(cleanContent);
    const pseudo = await freshPseudo(user);

    await set(newPostRef, {
      title: "",
      content: cleanContent,
      posterId: user.userId,
      posterPseudo: pseudo,
      likeCount: 0,
      commentCount: 0,
      edited: false,
      createdAt: now,
      likePreview: [],
      ...(cleanPoll ? { poll: cleanPoll } : {}),
      ...(hashtags.length ? { hashtags } : {}),
    });

    // The public index is what the feed reads: without it the post exists but
    // never shows up again after a reload. Write it on its own so a hashtag
    // failure can never prevent the post from being indexed.
    try {
      await set(ref(db, `${P}/postIndex/${newPostRef.key}`), {
        posterId: user.userId,
        createdAt: now,
      });
    } catch (e) {
      console.warn("Post index update failed:", e);
    }

    if (hashtags.length) {
      try {
        const updates = {};
        hashtags.forEach((tag) => {
          updates[`${P}/hashtags/${tag}/posts/${newPostRef.key}`] = now;
        });
        await update(ref(db), updates);
      } catch (e) {
        // Best effort: the hashtags are already stored on the post itself.
        console.warn("Hashtag index update failed:", e);
      }
    }

    invalidatePostsCache();

    return { _id: newPostRef.key };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// Repost: creates a new post that embeds a reference to the original.
// The original post is never modified.
const repostPost = async (original, user) => {
  try {
    if (!original || !original._id || !user || !user.userId) {
      return { error: "Cannot repost" };
    }

    const newPostRef = push(ref(db, P + "/posts"));
    const now = Date.now();
    const pseudo = await freshPseudo(user);

    // Atomic write of everything the reposter owns. The original's counter
    // is written separately: rules only allow its author to change it.
    await update(ref(db), {
      [`${P}/posts/${newPostRef.key}`]: {
        title: original.title || "",
        content: "",
        posterId: user.userId,
        posterPseudo: pseudo,
        repostOf: {
          postId: original._id,
          pseudo: original.poster && original.poster.username,
        },
        likeCount: 0,
        commentCount: 0,
        edited: false,
        createdAt: now,
        likePreview: [],
      },
      [`${P}/postIndex/${newPostRef.key}`]: {
        posterId: user.userId,
        createdAt: now,
      },
      [`${P}/postReposts/${original._id}/${newPostRef.key}`]: {
        createdAt: now,
      },
      [`${P}/userReposts/${user.userId}/${original._id}`]: {
        repostId: newPostRef.key,
        createdAt: now,
      },
    });
    // Best effort: only the original author (or staff) may update this.
    await update(ref(db), {
      [`${P}/posts/${original._id}/repostCount`]: increment(1),
    }).catch(() => {});

    invalidatePostsCache();

    return { _id: newPostRef.key };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// One vote per member; voting again replaces the previous choice.
const voteOnPoll = async (postId, optionId, user) => {
  if (!user || !user.userId) return { error: "Sign in to vote" };
  if (!postId || !optionId) return { error: "Invalid vote" };
  try {
    await set(
      ref(db, `${P}/posts/${postId}/poll/votes/${user.userId}`),
      optionId
    );
    invalidatePostsCache();
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
};

// Quote repost: a normal post with its own comment that embeds the
// original. It does not touch the repost counter/index.
const quotePost = async (original, user, content) => {
  try {
    if (!original || !original._id || !user || !user.userId) {
      return { error: "Cannot quote this post" };
    }
    const text = String(content || "").trim();
    if (!text) return { error: "Write something to quote" };
    if (text.length > 20000) return { error: "Post is too long" };

    const newPostRef = push(ref(db, P + "/posts"));
    const createdAt = Date.now();
    const pseudo = await freshPseudo(user);
    await update(ref(db), {
      [`${P}/posts/${newPostRef.key}`]: {
        title: original.title || "",
        content: filter.clean(text),
        posterId: user.userId,
        posterPseudo: pseudo,
        repostOf: {
          postId: original._id,
          pseudo: original.poster && original.poster.username,
          quote: true,
        },
        likeCount: 0,
        commentCount: 0,
        edited: false,
        createdAt,
        likePreview: [],
      },
      [`${P}/postIndex/${newPostRef.key}`]: {
        posterId: user.userId,
        createdAt,
      },
    });

    invalidatePostsCache();
    return { _id: newPostRef.key };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// Undo a repost: deletes the repost post (cascade decrements the
// original's repostCount) and removes the reverse index entry.
const unrepostPost = async (postId, user) => {
  try {
    if (!postId || !user || !user.userId) {
      return { error: "Cannot unrepost" };
    }

    const snap = await get(
      ref(db, `${P}/userReposts/${user.userId}/${postId}`)
    );
    if (!snap.exists()) {
      return { error: "Post is not reposted" };
    }

    const repostId = snap.val().repostId;
    const raw = repostId ? await getRawPost(repostId) : null;

    if (raw) {
      await deletePostCascade(repostId, raw);
    } else {
      await Promise.all([
        remove(ref(db, `${P}/postReposts/${postId}/${repostId}`)),
        remove(ref(db, `${P}/posts/${repostId}`)),
      ]);
    }

    await remove(ref(db, `${P}/userReposts/${user.userId}/${postId}`));
    invalidatePostsCache();

    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const updatePost = async (postId, user, data) => {
  try {
    const raw = await getRawPost(postId);

    if (!raw) {
      return { error: "Post does not exist" };
    }

    if (raw.posterId !== user.userId && !user.isAdmin) {
      return { error: "Not authorized to update post" };
    }

    const previousContent = String(raw.content || "");
    const nextContent = filter.clean(data.content);
    if (previousContent !== nextContent) {
      // Keep the previous version so the author can review edit history.
      await set(ref(db, `${P}/posts/${postId}/editHistory/${Date.now()}`), {
        content: previousContent,
        editedAt: Date.now(),
      }).catch(() => {});
    }

    await update(ref(db, P + "/posts/" + postId), {
      content: nextContent,
      edited: true,
    });

    invalidatePostsCache();

    const updated = await getRawPost(postId);
    return postToJSON(updated.id, updated);
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getEditHistory = async (postId) => {
  try {
    const snap = await get(ref(db, `${P}/posts/${postId}/editHistory`));
    const entries = [];
    if (snap.exists()) {
      snap.forEach((child) => {
        entries.push({ id: child.key, ...(child.val() || {}) });
      });
    }
    return entries.sort((a, b) => (b.editedAt || 0) - (a.editedAt || 0));
  } catch (err) {
    console.log(err);
    return [];
  }
};

const deletePostCascade = async (postId, rawPost) => {
  // If this post is itself a repost, remove it from the original's index
  // and decrement the original's repost counter.
  if (rawPost && rawPost.repostOf && rawPost.repostOf.postId) {
    const origId = rawPost.repostOf.postId;
    const origSnap = await get(ref(db, `${P}/posts/${origId}`));
    const origCount = origSnap.exists()
      ? (origSnap.val().repostCount || 0)
      : 0;
    await update(ref(db), {
      [`${P}/postReposts/${origId}/${postId}`]: null,
      [`${P}/posts/${origId}/repostCount`]: Math.max(0, origCount - 1),
    });
  }

  // Remove the repost index of this post (reposts of it stay as posts,
  // their embeds will show "no longer available")
  await remove(ref(db, `${P}/postReposts/${postId}`));

  // Delete likes
  const likesSnap = await get(ref(db, `${P}/postLikes/${postId}`));
  if (likesSnap.exists()) {
    const removals = [];
    likesSnap.forEach((child) => {
      removals.push(remove(ref(db, `${P}/postLikes/${postId}/${child.key}`)));
      removals.push(
        remove(ref(db, `${P}/userPostLikes/${child.key}/${postId}`))
      );
    });
    await Promise.all(removals);
  }

  // Delete comments (all belong to this post). One atomic multi-path update
  // so the commentIndex rules can still read commenterId while deleting.
  const commentsSnap = await get(ref(db, `${P}/postComments/${postId}`));
  if (commentsSnap.exists()) {
    const removals = {};
    commentsSnap.forEach((child) => {
      const comment = child.val();
      removals[`${P}/postComments/${postId}/${child.key}`] = null;
      removals[`${P}/commentIndex/${child.key}`] = null;
      if (comment.commenterId) {
        removals[
          `${P}/userPostComments/${comment.commenterId}/${child.key}`
        ] = null;
      }
      // Free the RTDB-hosted images embedded in this comment
      deleteImagesInText(comment && comment.content);
    });
    if (Object.keys(removals).length) {
      await update(ref(db), removals);
    }
  }

  // Free the RTDB-hosted images embedded in the post itself
  deleteImagesInText(rawPost && (rawPost.content || rawPost.text));

  // Delete view analytics for this post
  await remove(ref(db, `${P}/postViews/${postId}`));

  if (rawPost && Array.isArray(rawPost.hashtags)) {
    const tagRemovals = rawPost.hashtags.map((tag) =>
      remove(ref(db, `${P}/hashtags/${String(tag).toLowerCase()}/posts/${postId}`))
    );
    try { await Promise.all(tagRemovals); } catch (e) {}
  }

  // Remove reports for this post
  try {
    await remove(ref(db, `${P}/postReports/${postId}`));
  } catch (e) {}

  invalidatePostsCache();
  await remove(ref(db, P + "/postIndex/" + postId)).catch(() => {});
  await remove(ref(db, P + "/posts/" + postId));
};

const deletePost = async (postId, user) => {
  try {
    const raw = await getRawPost(postId);

    if (!raw) {
      return { error: "Post does not exist" };
    }

    if (
      raw.posterId !== user.userId &&
      !user.isAdmin &&
      !(await isStaff(user.userId))
    ) {
      return { error: "Not authorized to delete post" };
    }

    await deletePostCascade(postId, raw);

    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// ---- Pending like queue (offline tolerance) ----
// Like/unlike actions that can't reach Firebase are stored in
// localStorage and replayed by flushPendingLikes once we're back online.
const PENDING_LIKES_KEY = "colobri_pending_likes";
let flushingLikes = false;

const readPendingLikes = () => {
  try {
    return JSON.parse(localStorage.getItem(PENDING_LIKES_KEY) || "[]");
  } catch (err) {
    return [];
  }
};

const writePendingLikes = (list) => {
  try {
    localStorage.setItem(PENDING_LIKES_KEY, JSON.stringify(list));
  } catch (err) {}
};

const queueLikeAction = (postId, action, user) => {
  const list = readPendingLikes().filter(
    (p) => !(p.postId === postId && p.uid === user.userId)
  );
  list.push({
    postId,
    action,
    uid: user.userId,
    username: user.username,
    ts: Date.now(),
  });
  writePendingLikes(list);
};

const isQueueableError = (err) => {
  const code = err && err.code;
  return !code || !["PERMISSION_DENIED", "UNAUTHENTICATED"].includes(code);
};

// Replays queued like/unlike actions for the current user, in order.
// Entries are removed from the cache only once the server confirms them.
const flushPendingLikes = async (user) => {
  if (!user || !user.userId || flushingLikes) return;
  flushingLikes = true;

  try {
    const queue = readPendingLikes();
    const mine = queue.filter((p) => p.uid === user.userId);
    const others = queue.filter((p) => p.uid !== user.userId);
    if (!mine.length) return;

    const remaining = [];
    for (const entry of mine) {
      try {
        const res =
          entry.action === "unlike"
            ? await syncLike(entry.postId, user, false)
            : await syncLike(entry.postId, user, true);
        if (!res || res.error) remaining.push(entry);
      } catch (err) {
        remaining.push(entry);
      }
    }

    writePendingLikes([...others, ...remaining]);
  } finally {
    flushingLikes = false;
  }
};

// Single source of truth for a like toggle. Reads the live postLikes
// node, no-ops when already in the desired state, and writes absolute
// counters so the count self-heals instead of drifting.
const syncLike = async (postId, user, wantLiked) => {
  const uid = user.userId;
  const snap = await get(ref(db, `${P}/postLikes/${postId}/${uid}`));
  const currently = snap.exists();

  if (currently === wantLiked) {
    return { success: true };
  }

  const likesSnap = await get(ref(db, `${P}/postLikes/${postId}`));
  const likes = [];
  let baseCount = 0;
  if (likesSnap.exists()) {
    likesSnap.forEach((child) => {
      // Count every like (including our own when unliking) directly while
      // iterating instead of relying on snapshot.numChildren().
      baseCount += 1;
      if (child.key === uid) return;
      likes.push({
        _id: child.key,
        username: child.val().pseudo,
        createdAt: child.val().createdAt || 0,
      });
    });
  }
  likes.sort((a, b) => b.createdAt - a.createdAt);

  const newCount = wantLiked ? baseCount + 1 : Math.max(0, baseCount - 1);

  const preview = likes.slice(0, 3).map(({ _id, username }) => ({
    _id,
    username,
  }));
  if (wantLiked) {
    preview.unshift({ _id: uid, username: user.username });
  }

  const now = Date.now();
  await update(ref(db), {
    [`${P}/postLikes/${postId}/${uid}`]: wantLiked
      ? { pseudo: user.username, createdAt: now }
      : null,
    [`${P}/userPostLikes/${uid}/${postId}`]: wantLiked ? { createdAt: now } : null,
  });

  invalidatePostsCache();
  return { success: true };
};

const likePost = async (postId, user) => {
  try {
    return await syncLike(postId, user, true);
  } catch (err) {
    console.log(err);
    if (isQueueableError(err)) {
      queueLikeAction(postId, "like", user);
      return { success: true, queued: true };
    }
    return { error: err.message };
  }
};

const unlikePost = async (postId, user) => {
  try {
    return await syncLike(postId, user, false);
  } catch (err) {
    console.log(err);
    if (isQueueableError(err)) {
      queueLikeAction(postId, "unlike", user);
      return { success: true, queued: true };
    }
    return { error: err.message };
  }
};

// A view only counts once per user per post per session, after the post
// has actually been read for a few seconds, and at most once per day
// across sessions — quick scrolls and reloads don't farm views.
const VIEW_MIN_DWELL = 5000;
const VIEW_COOLDOWN = 24 * 60 * 60 * 1000;
const sessionCountedViews = new Set();

// Records a post view for the current user and returns a cleanup
// function that adds the time spent on the post (dwell) when it unmounts.
const trackPostView = (postId, user, posterId) => {
  if (!user || !user.userId || !postId) return () => {};

  const uid = user.userId;
  const start = Date.now();
  const sessionKey = `${postId}:${uid}`;
  const tryCount = !sessionCountedViews.has(sessionKey);
  if (tryCount) sessionCountedViews.add(sessionKey);

  // Reading your own post doesn't count as a view.
  const canCount = tryCount && posterId !== uid;
  let countTimer = null;

  if (canCount) {
    countTimer = setTimeout(() => {
      get(ref(db, `${P}/postViews/${postId}/${uid}`))
        .then((snap) => {
          const prev = (snap.exists() && snap.val()) || {};
          const shouldCount =
            start - (prev.lastCountedViewAt || 0) > VIEW_COOLDOWN;

          const updates = {
            [`${P}/postViews/${postId}/${uid}/lastViewAt`]: start,
            [`${P}/userPostViews/${uid}/${postId}/lastViewAt`]: start,
          };
          if (shouldCount) {
            updates[`${P}/posts/${postId}/viewCount`] = increment(1);
            updates[`${P}/postViews/${postId}/${uid}/views`] = increment(1);
            updates[`${P}/postViews/${postId}/${uid}/lastCountedViewAt`] =
              Date.now();
          }
          return update(ref(db), updates).then(() => invalidatePostsCache());
        })
        .catch(() => {});
    }, VIEW_MIN_DWELL);
  }

  return () => {
    if (countTimer) clearTimeout(countTimer);
    const dwell = Math.min(Date.now() - start, 10 * 60 * 1000);
    get(ref(db, `${P}/postViews/${postId}/${uid}`))
      .then((snap) => {
        const prev = (snap.exists() && snap.val()) || {};
        return update(ref(db), {
          [`${P}/postViews/${postId}/${uid}/dwellMs`]:
            (prev.dwellMs || 0) + dwell,
          [`${P}/userPostViews/${uid}/${postId}/dwellMs`]: increment(dwell),
        });
      })
      .catch(() => {});
  };
};

const hasReportedPost = async (postId, uid) => {
  if (!postId || !uid) return false;
  try {
    const snap = await get(ref(db, `${P}/postReports/${postId}/${uid}`));
    return snap.exists();
  } catch (e) {
    return false;
  }
};

const reportPost = async (post, user, reason = "Inappropriate content") => {
  try {
    if (!user || !user.userId) {
      return { error: "You must be logged in to report a post" };
    }
    if (!post || !post._id) return { error: "Invalid post" };

    const uid = user.userId;
    const already = await hasReportedPost(post._id, uid);
    if (already) return { error: "already_reported" };
    await set(ref(db, `${P}/postReports/${post._id}/${uid}`), {
      postId: post._id,
      reporterUid: uid,
      reporter: user.username || null,
      poster: (post.poster && post.poster.username) || null,
      reason: String(reason).slice(0, 200),
      createdAt: Date.now(),
    });
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getReports = async (user) => {
  try {
    if (!user || !user.userId) return { error: "Not authorized" };
    const staffOk = user.isAdmin || (await isStaff(user.userId));
    if (!staffOk) return { error: "Not authorized" };
    const snap = await get(ref(db, `${P}/postReports`));
    const rows = [];
    if (snap.exists()) {
      for (const postChild of snap.children || []) {
        // compat: some SDKs expose .forEach
      }
    }
    // Use forEach to be safe
    const out = [];
    if (snap.exists()) {
      const promises = [];
      snap.forEach((postSnap) => {
        const postId = postSnap.key;
        const reports = [];
        postSnap.forEach((rSnap) => {
          reports.push({ uid: rSnap.key, ...(rSnap.val() || {}) });
        });
        reports.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        promises.push(
          getRawPost(postId)
            .then((raw) => ({
              postId,
              reports,
              post: raw ? postToJSON(postId, raw) : null,
            }))
            .catch(() => ({ postId, reports, post: null }))
        );
      });
      const loaded = await Promise.all(promises);
      loaded.sort((a, b) => {
        const ta = Math.max(...(a.reports.map((r) => r.createdAt || 0)), 0);
        const tb = Math.max(...(b.reports.map((r) => r.createdAt || 0)), 0);
        return tb - ta;
      });
      return { data: loaded };
    }
    return { data: [] };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getUserReports = async (user) => {
  try {
    if (!user || !user.userId) return { error: "Not authorized" };
    const staffOk = user.isAdmin || (await isStaff(user.userId));
    if (!staffOk) return { error: "Not authorized" };
    const snap = await get(ref(db, `${P}/userReports`));
    const rows = [];
    if (snap.exists()) {
      snap.forEach((targetSnap) => {
        const reports = [];
        targetSnap.forEach((rSnap) => {
          reports.push({ uid: rSnap.key, ...(rSnap.val() || {}) });
        });
        reports.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        if (reports.length) rows.push({ targetUid: targetSnap.key, reports });
      });
      rows.sort(
        (a, b) =>
          Math.max(...b.reports.map((r) => r.createdAt || 0), 0) -
          Math.max(...a.reports.map((r) => r.createdAt || 0), 0)
      );
    }
    return { data: rows };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const dismissUserReport = async (targetUid, reportUid, user) => {
  try {
    if (!user || !user.userId || !targetUid || !reportUid) {
      return { error: "Missing data" };
    }
    const staffOk = user.isAdmin || (await isStaff(user.userId));
    if (!staffOk) return { error: "Not authorized" };
    await remove(ref(db, `${P}/userReports/${targetUid}/${reportUid}`));
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const setReportStatus = async (postId, reportUid, user, status, action = "") => {
  try {
    if (!user || !user.userId) return { error: "Not authorized" };
    const staffOk = user.isAdmin || (await isStaff(user.userId));
    if (!staffOk) return { error: "Not authorized" };
    const allowed = ["pending", "reviewed", "resolved", "rejected"];
    if (!allowed.includes(status)) return { error: "Invalid status" };
    await update(ref(db, `${P}/postReports/${postId}/${reportUid}`), {
      status,
      action: String(action || "").slice(0, 64),
      reviewedBy: user.userId,
      reviewedAt: Date.now(),
    });
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const dismissReport = async (postId, reportUid, user) => {
  try {
    if (!user || !user.userId) return { error: "Not authorized" };
    const staffOk = user.isAdmin || (await isStaff(user.userId));
    if (!staffOk) return { error: "Not authorized" };
    if (!postId || !reportUid) return { error: "Missing data" };
    await remove(ref(db, `${P}/postReports/${postId}/${reportUid}`));
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const dismissAllReportsForPost = async (postId, user) => {
  try {
    if (!user || !user.userId) return { error: "Not authorized" };
    const staffOk = user.isAdmin || (await isStaff(user.userId));
    if (!staffOk) return { error: "Not authorized" };
    if (!postId) return { error: "Missing data" };
    await remove(ref(db, `${P}/postReports/${postId}`));
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const hasReportedUser = async (targetUid, uid) => {
  if (!targetUid || !uid) return false;
  try {
    const snap = await get(ref(db, `${P}/userReports/${targetUid}/${uid}`));
    return snap.exists();
  } catch (e) {
    return false;
  }
};

const reportUser = async (target, user, reason = "Inappropriate behavior") => {
  try {
    if (!user || !user.userId) return { error: "You must be logged in to report a user" };
    const targetUid = target && (target.userId || target._id);
    if (!targetUid) return { error: "Invalid user" };
    if (targetUid === user.userId) return { error: "Cannot report yourself" };
    const already = await hasReportedUser(targetUid, user.userId);
    if (already) return { error: "already_reported" };
    await set(ref(db, `${P}/userReports/${targetUid}/${user.userId}`), {
      targetUid,
      targetUsername: target.username || null,
      reporterUid: user.userId,
      reporter: user.username || null,
      reason: String(reason).slice(0, 200),
      createdAt: Date.now(),
    });
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getUserLikes = async (postId, anchor) => {
  try {
    const snap = await get(ref(db, P + "/postLikes/" + postId));
    const likes = [];

    if (snap.exists()) {
      snap.forEach((child) => {
        likes.push({ id: child.key, username: child.val().pseudo });
      });
    }

    likes.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

    let startIndex = 0;
    if (anchor) {
      const idx = likes.findIndex((like) => like.id === anchor);
      startIndex = idx >= 0 ? idx + 1 : 0;
    }

    const page = likes.slice(startIndex, startIndex + USER_LIKES_PAGE_SIZE);
    const hasMorePages = startIndex + USER_LIKES_PAGE_SIZE < likes.length;

    return { userLikes: page, hasMorePages, success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// ---------- Comments ----------

const commentToJSON = (id, raw) => ({
  _id: id,
  content: raw.content,
  commenter: {
    _id: raw.commenterId,
    userId: raw.commenterId,
    username: raw.commenterPseudo,
  },
  post: {
    _id: raw.postId,
    title: raw.postTitle,
  },
  parent: raw.parentId || null,
  children: [],
  edited: !!raw.edited,
  createdAt: raw.createdAt || 0,
});

const getPostCommentRaws = async (postId) => {
  const snap = await get(ref(db, `${P}/postComments/${postId}`));
  const comments = [];
  if (snap.exists()) {
    snap.forEach((child) => {
      comments.push({ id: child.key, ...child.val() });
    });
  }
  return comments;
};

const buildCommentTree = (rawComments) => {
  const map = {};
  const roots = [];

  rawComments
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .forEach((comment) => {
      map[comment.id] = { raw: comment, json: commentToJSON(comment.id, comment) };
    });

  Object.values(map).forEach(({ raw, json }) => {
    if (raw.parentId && map[raw.parentId]) {
      map[raw.parentId].json.children.push(json);
    } else {
      roots.push(json);
    }
  });

  return roots;
};

const getCommentIndex = async (commentId) => {
  const snap = await get(ref(db, `${P}/commentIndex/${commentId}`));
  return snap.exists() ? snap.val() : null;
};

const getComments = async (params) => {
  try {
    const postId = params.id;
    const [rawComments, blocked, muted] = await Promise.all([
      getPostCommentRaws(postId),
      getBlockedUids(),
      getMutedUids().catch(() => new Set()),
    ]);
    // Hide comments written by blocked, muted or suspended accounts.
    const hiddenAuthors = new Set();
    const authorIds = [
      ...new Set(rawComments.map((c) => c.commenterId).filter(Boolean)),
    ];
    await Promise.all(
      authorIds.map(async (uid) => {
        if (isHiddenAccount(await getModerationStatus(uid))) {
          hiddenAuthors.add(uid);
        }
      })
    );
    const visible = rawComments.filter(
      (comment) =>
        !blocked.has(comment.commenterId) &&
        !muted.has(comment.commenterId) &&
        !hiddenAuthors.has(comment.commenterId)
    );
    return buildCommentTree(visible);
  } catch (err) {
    console.log(err);
    return [];
  }
};

const getUserComments = async (params) => {
  try {
    const userId = params.id;
    const { query } = params;
    const sortBy = (query && query.sortBy) || "-createdAt";

    const snap = await get(ref(db, `${P}/userPostComments/${userId}`));
    const entries = [];

    if (snap.exists()) {
      snap.forEach((child) => {
        entries.push({ commentId: child.key, ...child.val() });
      });
    }

    const comments = (
      await Promise.all(
        entries.map(async (entry) => {
          const commentSnap = await get(
            ref(db, `${P}/postComments/${entry.postId}/${entry.commentId}`)
          );
          return commentSnap.exists()
            ? { id: entry.commentId, ...commentSnap.val() }
            : null;
        })
      )
    ).filter(Boolean);

    const allPosts = await getAllPosts();
    const gate = await buildVisibilityGate(currentUser());
    const byId = new Map(allPosts.map((p) => [p.id, p]));
    const visibleComments = comments.filter((comment) => {
      const post = comment.postId ? byId.get(comment.postId) : null;
      return !post || canSeeAuthor(gate, post.posterId);
    });

    if (sortBy === "createdAt") {
      visibleComments.sort((a, b) => a.createdAt - b.createdAt);
    } else {
      visibleComments.sort((a, b) => b.createdAt - a.createdAt);
    }

    return visibleComments.map((c) => commentToJSON(c.id, c));
  } catch (err) {
    console.log(err);
    return [];
  }
};

const createComment = async (comment, params, user) => {
  try {
    const rl = hitRateLimit("createComment", 40, 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    const postId = params.id;
    const { content, parentId } = comment;

    const rawPost = await getRawPost(postId);
    if (!rawPost) {
      return { error: "Post not found" };
    }

    const cleanContent = filter.clean(content);

    const newCommentRef = push(ref(db, `${P}/postComments/${postId}`));
    const now = Date.now();
    const pseudo = await freshPseudo(user);

    await set(newCommentRef, {
      content: cleanContent,
      commenterId: user.userId,
      commenterPseudo: pseudo,
      parentId: parentId || null,
      postId,
      postTitle: rawPost.title,
      edited: false,
      createdAt: now,
    });

    await set(ref(db, `${P}/commentIndex/${newCommentRef.key}`), postId);
    await set(ref(db, `${P}/userPostComments/${user.userId}/${newCommentRef.key}`), {
      postId,
      createdAt: now,
    });

    await update(ref(db), {
      [`${P}/posts/${postId}/commentCount`]:
        (rawPost.commentCount || 0) + 1,
    });

    invalidatePostsCache();

    return {
      _id: newCommentRef.key,
      content: cleanContent,
      commenter: {
        _id: user.userId,
        userId: user.userId,
        username: user.username,
      },
      post: {
        _id: postId,
        title: (rawPost.title || rawPost.content || "").slice(0, 80),
      },
      parent: parentId || null,
      children: [],
      edited: false,
      createdAt: now,
    };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getCommentWithChildren = async (postId, commentId) => {
  const rawComments = await getPostCommentRaws(postId);
  const tree = buildCommentTree(rawComments);

  const find = (nodes) => {
    for (const node of nodes) {
      if (node._id === commentId) return node;
      const found = find(node.children);
      if (found) return found;
    }
    return null;
  };

  return find(tree);
};

const updateComment = async (commentId, user, data) => {
  try {
    const postId = await getCommentIndex(commentId);

    if (!postId) {
      return { error: "Comment not found" };
    }

    const snap = await get(ref(db, `${P}/postComments/${postId}/${commentId}`));

    if (!snap.exists()) {
      return { error: "Comment not found" };
    }

    const comment = snap.val();

    if (
      comment.commenterId !== user.userId &&
      !user.isAdmin &&
      !(await isStaff(user.userId))
    ) {
      return { error: "Not authorized to update comment" };
    }

    if (!data.content) {
      return { error: "All input required" };
    }

    await update(ref(db, `${P}/postComments/${postId}/${commentId}`), {
      content: filter.clean(data.content),
      edited: true,
    });

    const updated = await getCommentWithChildren(postId, commentId);
    return updated || { error: "Comment not found" };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const collectDescendants = (rawComments, commentId) => {
  const ids = [commentId];
  const queue = [commentId];

  while (queue.length > 0) {
    const current = queue.shift();
    rawComments.forEach((c) => {
      if (c.parentId === current && !ids.includes(c.id)) {
        ids.push(c.id);
        queue.push(c.id);
      }
    });
  }

  return ids;
};

const deleteComment = async (commentId, user) => {
  try {
    const postId = await getCommentIndex(commentId);

    if (!postId) {
      return { error: "Comment not found" };
    }

    const snap = await get(ref(db, `${P}/postComments/${postId}/${commentId}`));

    if (!snap.exists()) {
      return { error: "Comment not found" };
    }

    const comment = snap.val();

    const rawPost = await getRawPost(postId);
    const canModerate =
      user.isAdmin ||
      (rawPost && rawPost.posterId === user.userId) ||
      (await isStaff(user.userId));

    if (comment.commenterId !== user.userId && !canModerate) {
      return { error: "Not authorized to delete comment" };
    }

    const rawComments = await getPostCommentRaws(postId);
    // A commenter may only cascade their own replies; post owners and staff
    // may remove the whole thread. Leaving someone else's reply in place is
    // better than a partial deletion that fails on the rules.
    const idsToDelete = collectDescendants(rawComments, commentId).filter(
      (id) =>
        id === commentId ||
        canModerate ||
        (rawComments.find((c) => c.id === id) || {}).commenterId ===
          user.userId
    );

    // Delete everything in one multi-path update. The commentIndex rule
    // reads commenterId from postComments, so deleting those entries
    // concurrently could hit a permission error once the comment is gone.
    // Updates evaluate rules against the pre-write state, making this atomic.
    const removals = {};
    idsToDelete.forEach((id) => {
      const raw =
        rawComments.find((c) => c.id === id) ||
        (id === commentId ? { id, ...comment } : { id });
      removals[`${P}/postComments/${postId}/${id}`] = null;
      removals[`${P}/commentIndex/${id}`] = null;
      if (raw.commenterId) {
        removals[`${P}/userPostComments/${raw.commenterId}/${id}`] = null;
      }
      // Free the RTDB-hosted images embedded in this comment
      deleteImagesInText(raw && raw.content);
    });
    if (Object.keys(removals).length) {
      await update(ref(db), removals);
    }

    // Recount remaining comments
    const remainingSnap = await get(ref(db, `${P}/postComments/${postId}`));
    const remaining = remainingSnap.exists() ? remainingSnap.size : 0;
    await set(ref(db, `${P}/posts/${postId}/commentCount`), remaining);

    invalidatePostsCache();

    return commentToJSON(commentId, { id: commentId, ...comment });
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

export {
  getPost,
  getPosts,
  getAllPosts,
  postToJSON,
  createPost,
  repostPost,
  unrepostPost,
  updatePost,
  getEditHistory,
  quotePost,
  voteOnPoll,
  deletePost,
  getUserComments,
  getUserLikedPosts,
  getComments,
  createComment,
  deleteComment,
  updateComment,
  likePost,
  unlikePost,
  flushPendingLikes,
  getUserLikes,
  trackPostView,
  hasReportedPost,
  reportPost,
  reportUser,
  hasReportedUser,
  getReports,
  getUserReports,
  dismissUserReport,
  dismissReport,
  setReportStatus,
  dismissAllReportsForPost,
};
