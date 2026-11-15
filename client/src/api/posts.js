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
import { isLoggedIn, filter } from "../helpers/authHelper";
import { rankPostsForUser } from "./recommendations";
import { hitRateLimit, rateLimitError } from "../helpers/rateLimit";
import { deleteImagesInText } from "./images";

const PAGE_SIZE = 10;
const USER_LIKES_PAGE_SIZE = 10;

const P = "postit";

const currentUser = () => isLoggedIn();

// RTDB stores arrays as objects with numeric keys — normalize back to arrays
const toArray = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.values(value);
  return [];
};

const postToJSON = (id, raw) => ({
  _id: id,
  title: raw.title,
  content: raw.content,
  posterId: raw.posterId,
  poster: {
    _id: raw.posterId,
    userId: raw.posterId,
    username: raw.posterPseudo,
  },
  likeCount: raw.likeCount || 0,
  commentCount: raw.commentCount || 0,
  viewCount: raw.viewCount || 0,
  edited: !!raw.edited,
  createdAt: raw.createdAt || 0,
  likePreview: toArray(raw.likePreview),
  repostOf: raw.repostOf || null,
  repostCount: raw.repostCount || 0,
});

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

  const snap = await get(ref(db, P + "/posts"));
  const posts = [];
  if (snap.exists()) {
    snap.forEach((child) => {
      posts.push({ id: child.key, ...child.val() });
    });
  }
  allPostsCache = posts;
  allPostsCacheTime = Date.now();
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
    snap.forEach((child) => repostedIds.add(child.key));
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

const getPosts = async (token, query) => {
  try {
    let {
      page = 1,
      sortBy = "-createdAt",
      author,
      search,
      following,
      recommended,
    } = query || {};
    page = parseInt(page) || 1;

    const user = currentUser();

    const allPosts = await getAllPosts();
    let posts = allPosts;

    if (following && user) {
      const followsSnap = await get(ref(db, P + "/follows/" + user.userId));
      const followedIds = new Set();
      if (followsSnap.exists()) {
        followsSnap.forEach((child) => followedIds.add(child.key));
      }
      posts = posts.filter((post) => followedIds.has(post.posterId));
    }

    if (author) {
      posts = posts.filter((post) => post.posterPseudo === author);
    }

    if (search) {
      const needle = search.toLowerCase();
      posts = posts.filter((post) =>
        (post.title || "").toLowerCase().includes(needle)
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

    const post = postToJSON(raw.id, raw);
    const user = currentUser();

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

    await applyLiked(validPosts, user && user.userId);

    return { data: validPosts, count };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const createPost = async (post, user) => {
  try {
    const rl = hitRateLimit("createPost", 15, 60 * 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    const { title, content } = post;

    if (!(title && content)) {
      return { error: "All input required" };
    }

    const cleanTitle = filter.clean(title);
    const cleanContent = filter.clean(content);

    const newPostRef = push(ref(db, P + "/posts"));

    await set(newPostRef, {
      title: cleanTitle,
      content: cleanContent,
      posterId: user.userId,
      posterPseudo: user.username,
      likeCount: 0,
      commentCount: 0,
      edited: false,
      createdAt: Date.now(),
      likePreview: [],
    });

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

    // Single atomic write: the repost post + repost index + counter
    await update(ref(db), {
      [`${P}/posts/${newPostRef.key}`]: {
        title: original.title || "",
        content: "",
        posterId: user.userId,
        posterPseudo: user.username,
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
      [`${P}/postReposts/${original._id}/${newPostRef.key}`]: {
        createdAt: now,
      },
      [`${P}/userReposts/${user.userId}/${original._id}`]: {
        repostId: newPostRef.key,
        createdAt: now,
      },
      [`${P}/posts/${original._id}/repostCount`]: increment(1),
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

    await update(ref(db, P + "/posts/" + postId), {
      content: filter.clean(data.content),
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

  // Delete comments (all belong to this post)
  const commentsSnap = await get(ref(db, `${P}/postComments/${postId}`));
  if (commentsSnap.exists()) {
    const removals = [];
    commentsSnap.forEach((child) => {
      const comment = child.val();
      removals.push(
        remove(ref(db, `${P}/postComments/${postId}/${child.key}`))
      );
      removals.push(remove(ref(db, `${P}/commentIndex/${child.key}`)));
      if (comment.commenterId) {
        removals.push(
          remove(
            ref(db, `${P}/userPostComments/${comment.commenterId}/${child.key}`)
          )
        );
      }
      // Free the RTDB-hosted images embedded in this comment
      deleteImagesInText(comment && comment.content);
    });
    await Promise.all(removals);
  }

  // Free the RTDB-hosted images embedded in the post itself
  deleteImagesInText(rawPost && (rawPost.content || rawPost.text));

  // Delete view analytics for this post
  await remove(ref(db, `${P}/postViews/${postId}`));

  invalidatePostsCache();
  await remove(ref(db, P + "/posts/" + postId));
};

const deletePost = async (postId, user) => {
  try {
    const raw = await getRawPost(postId);

    if (!raw) {
      return { error: "Post does not exist" };
    }

    if (raw.posterId !== user.userId && !user.isAdmin) {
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
  if (likesSnap.exists()) {
    likesSnap.forEach((child) => {
      if (child.key === uid) return;
      likes.push({
        _id: child.key,
        username: child.val().pseudo,
        createdAt: child.val().createdAt || 0,
      });
    });
  }
  likes.sort((a, b) => b.createdAt - a.createdAt);

  const baseCount = likesSnap.exists() ? likesSnap.numChildren() : 0;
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
    [`${P}/posts/${postId}/likeCount`]: newCount,
    [`${P}/posts/${postId}/likePreview`]: preview.slice(0, 3),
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

// A view only counts once per user per post per session, and at most
// once every VIEW_COOLDOWN across sessions — reloads don't farm views.
const VIEW_COOLDOWN = 30 * 60 * 1000;
const sessionCountedViews = new Set();

// Records a post view for the current user and returns a cleanup
// function that adds the time spent on the post (dwell) when it unmounts.
const trackPostView = (postId, user) => {
  if (!user || !user.userId || !postId) return () => {};

  const uid = user.userId;
  const start = Date.now();
  const sessionKey = `${postId}:${uid}`;
  const tryCount = !sessionCountedViews.has(sessionKey);
  if (tryCount) sessionCountedViews.add(sessionKey);

  get(ref(db, `${P}/postViews/${postId}/${uid}`))
    .then((snap) => {
      const prev = (snap.exists() && snap.val()) || {};
      const shouldCount =
        tryCount && start - (prev.lastCountedViewAt || 0) > VIEW_COOLDOWN;

      const updates = {
        [`${P}/postViews/${postId}/${uid}/lastViewAt`]: start,
        [`${P}/userPostViews/${uid}/${postId}/lastViewAt`]: start,
      };
      if (shouldCount) {
        updates[`${P}/posts/${postId}/viewCount`] = increment(1);
        updates[`${P}/postViews/${postId}/${uid}/views`] = increment(1);
        updates[`${P}/postViews/${postId}/${uid}/lastCountedViewAt`] = start;
      }
      return update(ref(db), updates).then(() => invalidatePostsCache());
    })
    .catch(() => {});

  return () => {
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
    const rawComments = await getPostCommentRaws(postId);
    return buildCommentTree(rawComments);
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

    if (sortBy === "createdAt") {
      comments.sort((a, b) => a.createdAt - b.createdAt);
    } else {
      comments.sort((a, b) => b.createdAt - a.createdAt);
    }

    return comments.map((c) => commentToJSON(c.id, c));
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

    await set(newCommentRef, {
      content: cleanContent,
      commenterId: user.userId,
      commenterPseudo: user.username,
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
      post: { _id: postId, title: rawPost.title },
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

    if (comment.commenterId !== user.userId && !user.isAdmin) {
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

    if (comment.commenterId !== user.userId && !user.isAdmin) {
      return { error: "Not authorized to delete comment" };
    }

    const rawComments = await getPostCommentRaws(postId);
    const idsToDelete = collectDescendants(rawComments, commentId);

    const removals = [];
    idsToDelete.forEach((id) => {
      const raw =
        rawComments.find((c) => c.id === id) ||
        (id === commentId ? { id, ...comment } : { id });
      removals.push(remove(ref(db, `${P}/postComments/${postId}/${id}`)));
      removals.push(remove(ref(db, `${P}/commentIndex/${id}`)));
      if (raw.commenterId) {
        removals.push(
          remove(ref(db, `${P}/userPostComments/${raw.commenterId}/${id}`))
        );
      }
      // Free the RTDB-hosted images embedded in this comment
      deleteImagesInText(raw && raw.content);
    });
    await Promise.all(removals);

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
};
