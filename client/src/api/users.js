import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { ref, get, set, update, remove, push, increment } from "firebase/database";
import { auth, db } from "../firebase";
import {
  filter,
  fetchProfile,
  invalidateProfileCache,
  profileToUser,
  buildSessionUser,
  loginUser,
  isLoggedIn,
  pseudoToKey,
  keyToPseudo,
  OFFICIAL_UID,
  BISTON_UID,
} from "../helpers/authHelper";
import { getFollowCounts } from "./follows";
import { refreshCertifications } from "../components/CertifiedBadge";
import {
  getEligibilityStats,
  missingRequirements,
  validateGoldProofs,
  GRACE_PERIOD_MS,
} from "../helpers/certRules";
import { deletePost, getAllPosts, postToJSON, unlikePost } from "./posts";
import { rankUsersForUser } from "./recommendations";
import { hitRateLimit, rateLimitError } from "../helpers/rateLimit";

const uidForPseudo = async (pseudo) => {
  const snap = await get(ref(db, "wouaffIds/" + pseudoToKey(pseudo)));
  return snap.exists() ? snap.val() : null;
};

// The username index changes rarely — cache it so user lists, search and
// suggestions don't re-download it on every call.
const IDS_TTL = 5 * 60 * 1000;
let idsCache = null;

const getWouaffIds = async () => {
  if (idsCache && Date.now() - idsCache.time < IDS_TTL) {
    return idsCache.data;
  }
  const snap = await get(ref(db, "wouaffIds"));
  const data = snap.exists() ? snap.val() : {};
  idsCache = { data, time: Date.now() };
  return data;
};

const invalidateIdsCache = () => {
  idsCache = null;
};

const idsToUsers = (data) => {
  const users = [];
  Object.entries(data || {}).forEach(([key, uid]) => {
    if (!key.startsWith("@") || !uid) return;
    users.push({
      _id: uid,
      userId: uid,
      username: keyToPseudo(key),
    });
  });
  return users;
};

// Official bot account (@colibri) that delivers certification requests
// and staff decisions inside the messenger.
const BOT_UID = OFFICIAL_UID;

// System notification written "from the bot" into a user's own DM with
// @colibri (certSystem marker — rules only allow it inside bot chats).
const sendBotNotice = async (uid, text) => {
  try {
    const chatId = [uid, BOT_UID].sort().join("_");
    await push(ref(db, `chats/${chatId}/msgs`), {
      from: BOT_UID,
      time: Date.now(),
      text,
      certSystem: true,
    });
    const entry = {
      lastMessageAt: Date.now(),
      lastMessage: text,
      unread: increment(1),
      botNotify: true,
    };
    await update(ref(db, `postit/userChats/${uid}/${chatId}`), entry).catch(
      () => set(ref(db, `postit/userChats/${uid}/${chatId}`), entry)
    );
  } catch (err) {
    console.log("bot notice failed", err);
  }
};

// Colibri Plus / Gold (certification) application: stored under
// postit/certificationRequests/{uid}; staff reviews and grants the badge.
// `extra` carries the Gold motive + proofs ({reason, proofs}).
const applyForCertification = async (user, tier = "plus", extra = {}) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) {
      return { error: "Not logged in" };
    }
    const targetTier = tier === "gold" ? "gold" : "plus";
    const now = Date.now();

    // --- Eligibility gates ----------------------------------------------
    let stats = null;
    let goldReason = null;
    let goldProofs = null;
    if (targetTier === "plus") {
      stats = await getEligibilityStats(uid);
      const missing = missingRequirements(stats);
      if (missing.length) {
        return {
          error:
            "You do not meet the requirements yet: " + missing.join(", ") + ".",
        };
      }
    } else {
      // Gold is reserved to already-certified members who justify a
      // known IRL personality / certified organization with proofs.
      const certSnap = await get(ref(db, `certifications/${uid}`));
      if (!certSnap.exists()) {
        return {
          error:
            "Colibri Gold is reserved for already certified Colibri members.",
        };
      }
      const check = validateGoldProofs(extra.reason, extra.proofs);
      if (check.error) return { error: check.error };
      goldReason = extra.reason;
      goldProofs = check.proofs;
    }

    await set(ref(db, `postit/certificationRequests/${uid}`), {
      appliedAt: now,
      pseudo: user.username || null,
      tier: targetTier,
      status: "pending",
      ...(stats ? { stats } : {}),
      ...(goldReason ? { reason: goldReason, proofs: goldProofs } : {}),
    });

    // Notify via the official bot in the messenger: a message "from Colibri"
    // carrying the reviewable request card.
    try {
      const chatId = [uid, BOT_UID].sort().join("_");
      const tierName = targetTier === "gold" ? "Colibri Gold" : "Colibri Plus";
      const text = `${tierName} certification application received — pending review by the team.`;
      await push(ref(db, `chats/${chatId}/msgs`), {
        from: BOT_UID,
        time: now,
        text,
        certRequest: {
          uid,
          pseudo: user.username || null,
          tier: targetTier,
          status: "pending",
          ...(goldReason ? { reason: goldReason, proofs: goldProofs } : {}),
        },
      });
      const chatEntry = { lastMessageAt: now, lastMessage: text };
      await set(ref(db, `postit/userChats/${uid}/${chatId}`), chatEntry);
    } catch (chatErr) {
      console.log("cert request chat notify failed", chatErr);
    }

    // Forward the reviewable request to staff: it lands in @biston's
    // DM with the official bot — a bot message carrying the request
    // card with Accept / Refuse buttons (staff only).
    try {
      const staffChatId = [BISTON_UID, BOT_UID].sort().join("_");
      const tierName = targetTier === "gold" ? "Colibri Gold" : "Colibri Plus";
      const staffText = `Nouvelle demande ${tierName} — @${
        user.username || uid
      }`;
      await push(ref(db, `chats/${staffChatId}/msgs`), {
        from: BOT_UID,
        time: now,
        text: staffText,
        certRequest: {
          uid,
          pseudo: user.username || null,
          tier: targetTier,
          status: "pending",
          ...(goldReason ? { reason: goldReason, proofs: goldProofs } : {}),
        },
      });
      const staffEntry = {
        lastMessageAt: now,
        lastMessage: staffText,
        unread: increment(1),
        botNotify: true,
      };
      await update(
        ref(db, `postit/userChats/${BISTON_UID}/${staffChatId}`),
        staffEntry
      ).catch(() =>
        set(
          ref(db, `postit/userChats/${BISTON_UID}/${staffChatId}`),
          staffEntry
        )
      );
    } catch (staffErr) {
      console.log("cert request staff notify failed", staffErr);
    }

    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// Staff decision on a certification request. `user` must be staff — the
// certifications write is enforced by the rules as well.
const reviewCertificationRequest = async (user, applicantUid, tier, accept) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid || !applicantUid) {
      return { error: "Missing data" };
    }

    await update(ref(db, `postit/certificationRequests/${applicantUid}`), {
      status: accept ? "accepted" : "refused",
      reviewedAt: Date.now(),
      reviewer: uid,
    });

    if (accept) {
      // Gold members get the "verified" tier badge, Plus members the classic one
      await set(
        ref(db, `certifications/${applicantUid}`),
        tier === "gold" ? { tier: "verified" } : true
      );
      refreshCertifications();
    }

    // Decision notification always comes "from Colibri": the official
    // bot writes into the applicant's DM with @colibri.
    try {
      const chatId = [applicantUid, BOT_UID].sort().join("_");
      const tierName =
        tier === "gold" ? "Colibri Gold" : "Colibri Plus";
      const text = accept
        ? `Good news: your ${tierName} application was accepted! The badge is now on your profile.`
        : `Your ${tierName} application was declined for now. You can submit a new application later.`;
      await push(ref(db, `chats/${chatId}/msgs`), {
        from: BOT_UID,
        time: Date.now(),
        text,
      });
      const chatEntry = { lastMessageAt: Date.now(), lastMessage: text };
      const entry = { ...chatEntry, unread: increment(1), botNotify: true };
      await update(
        ref(db, `postit/userChats/${applicantUid}/${chatId}`),
        entry
      ).catch(() =>
        set(ref(db, `postit/userChats/${applicantUid}/${chatId}`), {
          ...chatEntry,
          botNotify: true,
        })
      );
    } catch (chatErr) {
      console.log("cert review chat notify failed", chatErr);
    }

    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// Staff action from the certification board: remove a member's badge
// and notify them through the official bot.
const revokeCertification = async (user, targetUid) => {
  try {
    if (!targetUid) {
      return { error: "Missing data" };
    }
    await remove(ref(db, `certifications/${targetUid}`));
    refreshCertifications();

    try {
      const chatId = [targetUid, BOT_UID].sort().join("_");
      const text =
        "Your Colibri certification was removed by the team. For any questions, reply to this message.";
      await push(ref(db, `chats/${chatId}/msgs`), {
        from: BOT_UID,
        time: Date.now(),
        text,
      });
      const chatEntry = { lastMessageAt: Date.now(), lastMessage: text };
      const entry = { ...chatEntry, unread: increment(1), botNotify: true };
      await update(
        ref(db, `postit/userChats/${targetUid}/${chatId}`),
        entry
      ).catch(() =>
        set(ref(db, `postit/userChats/${targetUid}/${chatId}`), {
          ...chatEntry,
          botNotify: true,
        })
      );
    } catch (chatErr) {
      console.log("cert revoke notify failed", chatErr);
    }

    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// Retention check (runs periodically from App): certified members who
// no longer meet the requirements get a bot warning, then lose the
// badge after the grace period. Rules only allow the self-removal once
// the warning is older than GRACE_PERIOD_MS.
const checkCertificationHealth = async (user) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) return;

    const certSnap = await get(ref(db, `certifications/${uid}`));
    if (!certSnap.exists()) return;

    const warnRef = ref(db, `postit/certWarnings/${uid}`);
    const [warnSnap, stats] = await Promise.all([
      get(warnRef),
      getEligibilityStats(uid),
    ]);
    const missing = missingRequirements(stats);
    const now = Date.now();

    if (!missing.length) {
      // Conditions recovered — clear any pending warning
      if (warnSnap.exists()) await remove(warnRef).catch(() => {});
      return;
    }

    if (!warnSnap.exists()) {
      await set(warnRef, { warnedAt: now, missing });
      await sendBotNotice(
        uid,
        `Warning: you no longer meet the Colibri certification requirements (${missing.join(
          ", "
        )}). Your badge will be removed in 7 days if the situation does not change.`
      );
      return;
    }

    const warnedAt = (warnSnap.val() && warnSnap.val().warnedAt) || 0;
    if (now - warnedAt >= GRACE_PERIOD_MS) {
      await remove(ref(db, `certifications/${uid}`));
      await remove(warnRef).catch(() => {});
      refreshCertifications();
      await sendBotNotice(
        uid,
        "Your Colibri certification badge was removed: the requirements are no longer met. You can apply again once you meet them."
      );
    }
  } catch (err) {
    console.log("cert health check failed", err);
  }
};

// Current Colibri tier: "gold" | "plus" | null. Written by staff only.
const getSubscriptionTier = async (user) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) return null;
    const snap = await get(ref(db, `postit/subscriptionTier/${uid}`));
    if (!snap.exists()) return null;
    const val = snap.val();
    return val === "gold" || val === "plus" ? val : null;
  } catch (err) {
    console.log(err);
    return null;
  }
};

const getCertificationRequest = async (user) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) return null;
    const snap = await get(ref(db, `postit/certificationRequests/${uid}`));
    return snap.exists() ? snap.val() : null;
  } catch (err) {
    console.log(err);
    return null;
  }
};

const USERNAME_REGEX = /^[a-z0-9][a-z0-9._]{2,29}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_ERROR =
  "Username must be 3-30 characters: lowercase letters, numbers, _ and .";

// Certification system: VIP badge is shown only when the user is flagged
// in the staff-only "certifications" node (certifications/{uid} === true).
const getUserBadge = async (uid) => {
  try {
    const snap = await get(ref(db, "certifications/" + uid));
    if (!snap.exists()) return null;

    const value = snap.val();
    const tier =
      value === true
        ? "plus"
        : value && typeof value === "object" && value.tier
        ? value.tier
        : null;
    if (!tier) return null;

    return {
      id: tier === "verified" ? "verified" : "certified",
      name: tier === "verified" ? "Verified" : "Colibri Plus",
      description:
        tier === "verified"
          ? "Verified account — official or public figure"
          : "Colibri Plus member",
      iconUrl: null,
      certified: true,
      tier,
    };
  } catch (err) {
    return null;
  }
};

const friendlyAuthError = (err) => {
  switch (err.code) {
    case "auth/email-already-in-use":
      return "Email already in use";
    case "auth/invalid-email":
      return "Must be a valid email address";
    case "auth/weak-password":
      return "Password must be at least 6 characters long";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Email or password incorrect";
    default:
      return err.message;
  }
};

const signup = async (user) => {
  try {
    const rl = hitRateLimit("signup", 3, 10 * 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    const { username, email, password } = user;

    if (!(username && email && password)) {
      return { error: "All input required" };
    }

    const pseudo = String(username || "").trim().toLowerCase();

    if (!USERNAME_REGEX.test(pseudo)) {
      return { error: USERNAME_ERROR };
    }

    if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      return { error: "Must be a valid email address" };
    }
    if (email.trim().length > 254) {
      return { error: "Email address is too long" };
    }

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128 ||
      !/[A-Za-z]/.test(password) ||
      !/\d/.test(password)
    ) {
      return {
        error: "Password must be 8-128 characters with at least one letter and one number",
      };
    }

    if (await uidForPseudo(pseudo)) {
      return { error: "Username is already taken" };
    }

    const normalizedEmail = email.toLowerCase();

    if (filter.isProfane(pseudo)) {
      return { error: "Username cannot contain profanity" };
    }

    const cred = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      password
    );

    const now = Date.now();
    // Email is deliberately NOT stored in the public profile — it stays
    // in Firebase Auth only (profils/{uid} is world-readable).
    const profile = {
      pseudo,
      wouaffId: "@" + pseudo,
      bio: "",
      avatarUrl: "",
      status: "offline",
      createdAt: now,
      lastSeen: now,
    };

    // The RTDB auth token can lag a few hundred ms behind the freshly
    // created Firebase Auth session -> retry once on permission_denied.
    // Profile rules are field-level, so write each field separately.
    const writeProfile = async () => {
      const updates = {};
      Object.keys(profile).forEach((key) => {
        updates["/profils/" + cred.user.uid + "/" + key] = profile[key];
      });
      await update(ref(db), updates);
      await set(
        ref(db, "wouaffIds/" + pseudoToKey(pseudo)),
        cred.user.uid
      );
    };

    try {
      await writeProfile();
    } catch (writeErr) {
      if (!/permission_denied/i.test(writeErr && writeErr.message)) {
        throw writeErr;
      }
      await new Promise((resolve) => setTimeout(resolve, 800));
      await writeProfile();
    }

    invalidateIdsCache();

    return buildSessionUser(cred.user, profile);
  } catch (err) {
    console.log(err);
    return { error: friendlyAuthError(err) };
  }
};

const login = async (user) => {
  try {
    const rl = hitRateLimit("login", 8, 5 * 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    const { email, password } = user;

    if (!(email && password)) {
      return { error: "All input required" };
    }

    const cred = await signInWithEmailAndPassword(
      auth,
      email.toLowerCase(),
      password
    );

    const profile = await fetchProfile(cred.user.uid);

    if (!profile || !profile.pseudo) {
      return { error: "User profile not found" };
    }

    return buildSessionUser(cred.user, profile);
  } catch (err) {
    console.log(err);
    return { error: friendlyAuthError(err) };
  }
};

const getUser = async (params) => {
  try {
    const pseudo = params.id;

    const uid = await uidForPseudo(pseudo);

    if (!uid) {
      return { error: "User does not exist" };
    }

    const profile = await fetchProfile(uid);

    if (!profile) {
      return { error: "User does not exist" };
    }

    const user = profileToUser(uid, profile);

    const posts = (await getAllPosts())
      .filter((post) => post.posterId === uid)
      .map((p) => postToJSON(p.id, p))
      .sort((a, b) => b.createdAt - a.createdAt);

    let likeCount = 0;
    posts.forEach((post) => {
      likeCount += post.likeCount || 0;
    });

    const followCounts = await getFollowCounts(uid);
    const badge = await getUserBadge(uid);

    return {
      user: { ...user, badge },
      followCounts,
      posts: {
        count: posts.length,
        likeCount,
        data: posts,
      },
    };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

const getRandomUsers = async (query) => {
  try {
    let { size } = query || {};
    size = parseInt(size) || 5;

    const users = idsToUsers(await getWouaffIds());

    // Fisher-Yates shuffle, then take `size`
    for (let i = users.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [users[i], users[j]] = [users[j], users[i]];
    }

    return users.slice(0, Math.min(size, users.length));
  } catch (err) {
    console.log(err);
    return [];
  }
};

const getRecommendedUsers = async (query) => {
  try {
    let { size } = query || {};
    size = parseInt(size) || 5;

    const user = isLoggedIn();
    if (!user || !user.userId) {
      return getRandomUsers(query);
    }

    const candidates = idsToUsers(await getWouaffIds());

    const allPosts = await getAllPosts();
    const ranked = await rankUsersForUser(candidates, user.userId, allPosts);
    const suggestions = ranked.slice(0, Math.min(size, ranked.length));

    return suggestions.length ? suggestions : getRandomUsers(query);
  } catch (err) {
    console.log(err);
    return getRandomUsers(query);
  }
};

const searchUsers = async (query) => {
  try {
    const q = (query || "").toLowerCase().trim();
    if (!q) return [];

    const users = idsToUsers(await getWouaffIds()).filter((user) =>
      user.username.toLowerCase().includes(q)
    );

    return users.slice(0, 20);
  } catch (err) {
    console.log(err);
    return [];
  }
};

const updateUser = async (user, data) => {
  try {
    const uid = user._id || user.userId;

    const updates = {};
    let newUsername = null;

    if (typeof data.username === "string" && data.username.trim()) {
      const newPseudo = data.username.trim().toLowerCase();

      if (!USERNAME_REGEX.test(newPseudo)) {
        return { error: USERNAME_ERROR };
      }

      if (filter.isProfane(newPseudo)) {
        return { error: "Username cannot contain profanity" };
      }

      const profile = await fetchProfile(uid);
      const oldPseudo = profile && profile.pseudo;

      if (newPseudo !== oldPseudo) {
        const existing = await uidForPseudo(newPseudo);
        if (existing && existing !== uid) {
          return { error: "Username is already taken" };
        }

        updates["/profils/" + uid + "/pseudo"] = newPseudo;
        updates["/profils/" + uid + "/wouaffId"] = "@" + newPseudo;
        if (oldPseudo) {
          updates["/wouaffIds/" + pseudoToKey(oldPseudo)] = null;
        }
        updates["/wouaffIds/" + pseudoToKey(newPseudo)] = uid;
        newUsername = newPseudo;

        // Keep denormalized posterPseudo in sync on existing posts
        const userPosts = (await getAllPosts()).filter(
          (post) => post.posterId === uid
        );
        userPosts.forEach((post) => {
          updates["/postit/posts/" + post.id + "/posterPseudo"] = newPseudo;
        });

        // Same for commenterPseudo on this user's existing comments
        const myCommentsSnap = await get(
          ref(db, "postit/userPostComments/" + uid)
        );
        if (myCommentsSnap.exists()) {
          const indexSnap = await get(ref(db, "postit/commentIndex"));
          const index = indexSnap.exists() ? indexSnap.val() : {};
          myCommentsSnap.forEach((child) => {
            const pid = index[child.key];
            if (pid) {
              updates[
                "postit/postComments/" + pid + "/" + child.key + "/commenterPseudo"
              ] = newPseudo;
            }
          });
        }
      }
    }

    if (typeof data.avatarUrl === "string") {
      const avatarUrl = data.avatarUrl.trim();
      if (avatarUrl && !/^https?:\/\//i.test(avatarUrl)) {
        return { error: "Avatar URL must start with http:// or https://" };
      }
      updates["/profils/" + uid + "/avatarUrl"] = avatarUrl;
    }

    if (typeof data.biography === "string") {
      if (filter.isProfane(data.biography)) {
        return { error: "Biography cannot contain profanity" };
      }
      updates["/profils/" + uid + "/bio"] = filter.clean(data.biography);
    }

    if (typeof data.interests === "string") {
      if (filter.isProfane(data.interests)) {
        return { error: "Interests cannot contain profanity" };
      }
      updates["/profils/" + uid + "/interests"] = filter
        .clean(data.interests)
        .slice(0, 250);
    }

    if (Object.keys(updates).length > 0) {
      await update(ref(db), updates);
    }

    invalidateProfileCache(uid);
    invalidateIdsCache();

    // Keep the local session in sync after a username change
    const stored = isLoggedIn();
    if (stored && (stored.userId === uid || stored._id === uid)) {
      loginUser({
        ...stored,
        username: newUsername || stored.username,
      });
    }

    return { success: true, username: newUsername };
  } catch (err) {
    console.log(err);
    return { error: err.message };
  }
};

// GDPR right to erasure: removes the profile, posts, comments, likes,
// follows and the Firebase Auth account itself.
const deleteAccount = async (user) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) {
      return { error: "Not logged in" };
    }

    const P = "postit";
    const sessionUser = { ...user, userId: uid };

    // 1. Posts authored by the user (deletePost cascades likes/comments/views)
    const allPosts = await getAllPosts();
    const myPosts = allPosts.filter((p) => p.posterId === uid);
    for (const post of myPosts) {
      await deletePost(post.id, sessionUser);
    }

    // 2. Comments authored by the user on other people's posts
    const myCommentsSnap = await get(ref(db, `${P}/userPostComments/${uid}`));
    if (myCommentsSnap.exists()) {
      const commentIds = Object.keys(myCommentsSnap.val());
      const indexSnap = await get(ref(db, `${P}/commentIndex`));
      const index = indexSnap.exists() ? indexSnap.val() : {};
      const affectedPosts = new Set();

      for (const cid of commentIds) {
        const pid = index[cid];
        if (!pid) continue;
        affectedPosts.add(pid);
        await Promise.all([
          remove(ref(db, `${P}/postComments/${pid}/${cid}`)),
          remove(ref(db, `${P}/commentIndex/${cid}`)),
          remove(ref(db, `${P}/userPostComments/${uid}/${cid}`)),
        ]);
      }

      // Recount comments on the posts that lost comments
      for (const pid of affectedPosts) {
        const snap = await get(ref(db, `${P}/postComments/${pid}`));
        await set(
          ref(db, `${P}/posts/${pid}/commentCount`),
          snap.exists() ? snap.size : 0
        );
      }
    }

    // 3. Likes the user gave on other people's posts
    const myLikesSnap = await get(ref(db, `${P}/userPostLikes/${uid}`));
    if (myLikesSnap.exists()) {
      const likedPostIds = Object.keys(myLikesSnap.val());
      for (const pid of likedPostIds) {
        await unlikePost(pid, sessionUser);
      }
    }

    // 4. Follows / followers in both directions
    const [myFollowsSnap, myFollowersSnap] = await Promise.all([
      get(ref(db, `${P}/follows/${uid}`)),
      get(ref(db, `${P}/followers/${uid}`)),
    ]);
    const followRemovals = [];
    if (myFollowsSnap.exists()) {
      Object.keys(myFollowsSnap.val()).forEach((target) => {
        followRemovals.push(remove(ref(db, `${P}/follows/${uid}/${target}`)));
        followRemovals.push(
          remove(ref(db, `${P}/followers/${target}/${uid}`))
        );
      });
    }
    if (myFollowersSnap.exists()) {
      Object.keys(myFollowersSnap.val()).forEach((follower) => {
        followRemovals.push(
          remove(ref(db, `${P}/followers/${uid}/${follower}`))
        );
        followRemovals.push(
          remove(ref(db, `${P}/follows/${follower}/${uid}`))
        );
      });
    }
    await Promise.all(followRemovals);

    // 5. Personal nodes (each already scoped to this uid by the rules)
    // Also remove this user's view entries inside other people's posts.
    const myViewsSnap = await get(ref(db, `${P}/userPostViews/${uid}`));
    const viewRemovals = [];
    if (myViewsSnap.exists()) {
      myViewsSnap.forEach((child) => {
        viewRemovals.push(
          remove(ref(db, `${P}/postViews/${child.key}/${uid}`))
        );
      });
    }
    await Promise.all(viewRemovals);

    const cleanupPaths = [
      `profils/${uid}`,
      `wouaffIds/${pseudoToKey(user.username)}`,
      `postit/pubkeys/${uid}`,
      `postit/pubkeyHistory/${uid}`,
      `postit/e2eKeys/${uid}`,
      `postit/hiddenChats/${uid}`,
      `postit/userChats/${uid}`,
      `postit/certificationRequests/${uid}`,
      `postit/certWarnings/${uid}`,
      `postit/subscriptionTier/${uid}`,
      `stories/${uid}`,
      `postit/userPostViews/${uid}`,
      `postit/userReposts/${uid}`,
    ];
    await Promise.all(
      cleanupPaths.map((path) => remove(ref(db, path)).catch(() => {}))
    );

    // 6. Delete the Firebase Auth account itself
    localStorage.removeItem("user");
    await deleteUser(auth);

    return { success: true };
  } catch (err) {
    console.log(err);
    if (err && err.code === "auth/requires-recent-login") {
      return {
        error: "For security, please log out, log back in, then delete your account",
      };
    }
    return { error: err.message };
  }
};

export {
  signup,
  login,
  getUser,
  getRandomUsers,
  getRecommendedUsers,
  searchUsers,
  updateUser,
  deleteAccount,
  applyForCertification,
  reviewCertificationRequest,
  revokeCertification,
  checkCertificationHealth,
  getCertificationRequest,
  getSubscriptionTier,
};
