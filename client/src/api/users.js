import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import {
  ref,
  get,
  set,
  update,
  remove,
  push,
  increment,
  runTransaction,
} from "firebase/database";
import { auth, db } from "../firebase";
import {
  filter,
  fetchProfile,
  invalidateProfileCache,
  profileToUser,
  buildSessionUser,
  loginUser,
  isLoggedIn,
  isStaff,
  pseudoToKey,
  keyToPseudo,
  OFFICIAL_UID,
  BISTON_UID,
  isCertifiedUid,
} from "../helpers/authHelper";
import { friendlyError } from "../helpers/errorMessages";
import { getFollowCounts, getRelationship } from "./follows";
import { forgetInvite, getRememberedInvite } from "./invites";
import { logSecurityEvent } from "./securityLog";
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
import { COUNTRIES } from "../helpers/countries";
import { looksLikeUrl, normalizeWebsite } from "../helpers/validation";
import {
  normalizePrivacy,
  canViewProfile,
  RELATIONSHIP_NONE,
} from "../helpers/privacy";
import {
  getPrivateUids,
  invalidatePrivateUids,
} from "../helpers/privateIndex";
import {
  getModerationStatus,
  invalidateModeration,
} from "../helpers/moderation";
import { IDENTIFIER_REGEX, cleanIdentifierInput } from "../helpers/identifier";

export const uidForPseudo = async (pseudo) => {
  const snap = await get(ref(db, "wouaffIds/" + pseudoToKey(pseudo)));
  return snap.exists() ? snap.val() : null;
};

// Unverified accounts have 24h to confirm their email. After that their
// identifier is released so somebody else can register it.
export const VERIFY_WINDOW_MS = 24 * 60 * 60 * 1000;

export const getVerificationDeadline = async (user) => {
  if (!user) return null;
  try {
    const snap = await get(
      ref(db, `profils/${user.uid}/verificationExpiresAt`)
    );
    if (snap.exists() && typeof snap.val() === "number") return snap.val();
    // Accounts created before the expiry field existed: use Auth creation time.
    const created = user.metadata && Date.parse(user.metadata.creationTime);
    if (Number.isFinite(created)) return created + VERIFY_WINDOW_MS;
  } catch (e) {
    return null;
  }
  return null;
};

const isAbandonedClaim = async (ownerUid) => {
  if (!ownerUid) return true;
  try {
    const snap = await get(ref(db, `profils/${ownerUid}`));
    if (!snap.exists()) return true;
    const profile = snap.val() || {};
    // A verified account keeps its identifier forever.
    if (profile.emailVerified === true) return false;
    // For accounts created before the verification system was added,
    // consider them abandoned after 7 days to allow new users to claim.
    if (typeof profile.createdAt === "number") {
      const oldWindow = 7 * 24 * 60 * 60 * 1000; // 7 days
      return profile.createdAt + oldWindow < Date.now();
    }
    // For newer accounts, use the 24h verification window.
    if (typeof profile.verificationExpiresAt === "number") {
      return profile.verificationExpiresAt < Date.now();
    }
    // No recognizable date → assume not abandoned (safe default).
    return false;
  } catch (e) {
    return false;
  }
};

export const isPseudoAvailable = async (pseudo, uid) => {
  const owner = await uidForPseudo(pseudo);
  if (!owner || owner === uid) return true;
  return isAbandonedClaim(owner);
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

const idsToUsers = (data, privateUids = {}) => {
  const users = [];
  Object.entries(data || {}).forEach(([key, uid]) => {
    if (!key.startsWith("@") || !uid) return;
    users.push({
      _id: uid,
      userId: uid,
      username: keyToPseudo(key),
      isPrivate: !!privateUids[uid],
    });
  });
  return users;
};

// Official bot account (@Global) that delivers certification requests
// and staff decisions inside the messenger.
const BOT_UID = OFFICIAL_UID;

// System notification written "from the bot" into a user's own DM with
// @Global (certSystem marker — rules only allow it inside bot chats).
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
      unread: increment(1),
      botNotify: true,
    };
    await update(ref(db, `postit/userChats/${uid}/${chatId}`), entry).catch(
      () => set(ref(db, `postit/userChats/${uid}/${chatId}`), entry)
    );
  } catch (err) {
  }
};

// Moderation sanction notice delivered by the official bot. Includes the
// action, optional reason/duration and a link to the appeal page.
const notifyModerationAction = async (uid, { action, reason, duration } = {}) => {
  if (!uid) return;
  const labels = {
    warn: "Avertissement / Warning",
    suspend: "Suspension",
    unsuspend: "Suspension lev?e / Suspension lifted",
    ban: "Bannissement / Ban",
    unban: "Bannissement lev? / Ban lifted",
    restrict: "Restriction temporaire / Temporary restriction",
    unrestrict: "Restriction lev?e / Restriction lifted",
  };
  const label = labels[action] || action || "Mod?ration";
  const lines = [`[Mod?ration] ${label}`];
  if (reason) lines.push(`Motif / Reason: ${String(reason).slice(0, 200)}`);
  if (duration) lines.push(`Dur?e / Duration: ${duration}`);
  lines.push(`Contester / Appeal: /@${""}`); // replaced below
  // Resolve pseudo for a friendly appeal link; fall back to uid.
  let appealLink = `/@${uid}`;
  try {
    const snap = await get(ref(db, `profils/${uid}/pseudo`));
    if (snap.exists() && snap.val()) appealLink = `/@${snap.val()}`;
  } catch (e) {
    // ignore
  }
  lines[lines.length - 1] = `Contester / Appeal: ${appealLink}`;
  await sendBotNotice(uid, lines.join("\n"));
};

// Global Plus / Gold (certification) application: stored under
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
            "Global Gold is reserved for already certified Global members.",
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

    // Notify via the official bot in the messenger: a message "from Global"
    // carrying the reviewable request card.
    try {
      const chatId = [uid, BOT_UID].sort().join("_");
      const tierName = targetTier === "gold" ? "Global Gold" : "Global Plus";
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
      const chatEntry = { lastMessageAt: now };
      await set(ref(db, `postit/userChats/${uid}/${chatId}`), chatEntry);
    } catch (chatErr) {
    }

    // Forward the reviewable request to staff: it lands in @biston's
    // DM with the official bot — a bot message carrying the request
    // card with Accept / Refuse buttons (staff only).
    try {
      const staffChatId = [BISTON_UID, BOT_UID].sort().join("_");
      const tierName = targetTier === "gold" ? "Global Gold" : "Global Plus";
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
    }

    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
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
      // Business members get the gold badge, Plus members the blue one.
      // `since` powers the "Since ..." line of the badge hover.
      await set(
        ref(db, `certifications/${applicantUid}`),
        tier === "gold" ? { tier: "verified", since: Date.now() } : true
      );
      refreshCertifications();
    }

    // Decision notification always comes "from Global": the official
    // bot writes into the applicant's DM with @Global.
    try {
      const chatId = [applicantUid, BOT_UID].sort().join("_");
      const tierName =
        tier === "gold" ? "Global Gold" : "Global Plus";
      const text = accept
        ? `Good news: your ${tierName} application was accepted! The badge is now on your profile.`
        : `Your ${tierName} application was declined for now. You can submit a new application later.`;
      await push(ref(db, `chats/${chatId}/msgs`), {
        from: BOT_UID,
        time: Date.now(),
        text,
      });
      const chatEntry = { lastMessageAt: Date.now() };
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
    }

    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

// Staff action from the certification board: remove a member's badge
// and notify them through the official bot.
const revokeCertification = async (user, targetUid) => {
  try {
    if (!targetUid) {
      return { error: "Missing data" };
    }
    if (targetUid === BISTON_UID || targetUid === OFFICIAL_UID) {
      return { error: "This account's certification cannot be removed." };
    }
    await remove(ref(db, `certifications/${targetUid}`));
    // Losing the badge also drops image/GIF banners -> simple colored banner
    await set(ref(db, `profils/${targetUid}/bannerUrl`), "").catch(() => {});
    refreshCertifications();

    try {
      const chatId = [targetUid, BOT_UID].sort().join("_");
      const text =
        "Your Global certification was removed by the team. For any questions, reply to this message.";
      await push(ref(db, `chats/${chatId}/msgs`), {
        from: BOT_UID,
        time: Date.now(),
        text,
      });
      const chatEntry = { lastMessageAt: Date.now() };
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
    }

    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

// Staff grants a permanent badge (no request needed). tier: "plus" | "gold".
const setCertificationDirect = async (user, targetUid, tier) => {
  try {
    if (!targetUid) return { error: "Missing data" };
    const uid = user && (user.userId || user._id);
    if (!uid) return { error: "Not logged in" };
    const isStaffUser = await isStaff(uid);
    if (!isStaffUser && !(user && user.isAdmin)) {
      return { error: "Not authorized" };
    }
    if (tier !== "plus" && tier !== "gold") return { error: "Invalid tier" };
    await set(
      ref(db, `certifications/${targetUid}`),
      tier === "gold" ? { tier: "verified", since: Date.now() } : true
    );
    refreshCertifications();

    try {
      const chatId = [targetUid, BOT_UID].sort().join("_");
      const tierName = tier === "gold" ? "Global Gold" : "Global Plus";
      const text = `The team granted you ${tierName} (permanent).`;
      await push(ref(db, `chats/${chatId}/msgs`), {
        from: BOT_UID,
        time: Date.now(),
        text,
      });
      const chatEntry = { lastMessageAt: Date.now() };
      const entry = { ...chatEntry, unread: increment(1), botNotify: true };
      await update(ref(db, `postit/userChats/${targetUid}/${chatId}`), entry).catch(() =>
        set(ref(db, `postit/userChats/${targetUid}/${chatId}`), { ...chatEntry, botNotify: true })
      );
    } catch (chatErr) {
    }
    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

// ---------------------------------------------------------------------------
// Staff moderation
// ---------------------------------------------------------------------------

const moderateAccount = async (user, targetUid, fields) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid || !targetUid) return { error: "Missing data" };
    if (!(await isStaff(uid)) && !user.isAdmin) {
      return { error: "Not authorized" };
    }
    if (
      (targetUid === BISTON_UID || targetUid === OFFICIAL_UID) &&
      !(await isStaff(uid))
    ) {
      return { error: "This account cannot be moderated." };
    }
    await update(ref(db, `postit/moderation/${targetUid}`), fields);
    invalidateProfileCache(targetUid);
    invalidateModeration(targetUid);
    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

// Suspended: the account can still sign in, but its content (posts,
// comments, avatar, banner, bio...) is hidden from everyone except staff.
const setUserSuspension = async (
  user,
  targetUid,
  suspended,
  reason = "",
  options = {}
) => {
  const res = await moderateAccount(
    user,
    targetUid,
    suspended
      ? {
          suspended: true,
          suspendedAt: Date.now(),
          suspendedReason: String(reason || "").slice(0, 200),
        }
      : { suspended: false, suspendedAt: null, suspendedReason: null }
  );
  if (res && res.success && options.notify !== false) {
    await notifyModerationAction(targetUid, {
      action: suspended ? "suspend" : "unsuspend",
      reason: String(reason || "").slice(0, 200),
    }).catch(() => {});
  }
  return res;
};

// Banned: same hiding, plus the account cannot create content anymore.
const setUserBan = async (
  user,
  targetUid,
  banned,
  reason = "",
  options = {}
) => {
  const res = await moderateAccount(
    user,
    targetUid,
    banned
      ? {
          banned: true,
          bannedAt: Date.now(),
          bannedReason: String(reason || "").slice(0, 200),
        }
      : { banned: false, bannedAt: null, bannedReason: null }
  );
  if (res && res.success && options.notify !== false) {
    await notifyModerationAction(targetUid, {
      action: banned ? "ban" : "unban",
      reason: String(reason || "").slice(0, 200),
    }).catch(() => {});
  }
  return res;
};

// Temporary restriction: blocks posting/commenting until timestamp (rules enforce).
const setUserRestriction = async (user, targetUid, untilMs, reason = "", options = {}) => {
  const res = await moderateAccount(
    user,
    targetUid,
    untilMs
      ? {
          until: Number(untilMs),
          restrictedAt: Date.now(),
          restrictedReason: String(reason || "").slice(0, 200),
        }
      : { until: null, restrictedAt: null, restrictedReason: null }
  );
  if (res && res.success && options.notify !== false) {
    const duration = untilMs ? new Date(untilMs).toLocaleString() : "";
    await notifyModerationAction(targetUid, {
      action: untilMs ? "restrict" : "unrestrict",
      reason: String(reason || "").slice(0, 200),
      duration,
    }).catch(() => {});
  }
  return res;
};

// Warning (avertissement): no status change, just a formal bot notice.
const warnUser = async (user, targetUid, reason = "", options = {}) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid || !targetUid) return { error: "Missing data" };
    if (!(await isStaff(uid)) && !user.isAdmin) {
      return { error: "Not authorized" };
    }
    if (options.notify !== false) {
      await notifyModerationAction(targetUid, {
        action: "warn",
        reason: String(reason || "").slice(0, 200),
      });
    }
    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

const getCertificationRequestsList = async (user) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) return { error: "Not logged in" };
    const snap = await get(ref(db, "postit/certificationRequests"));
    const rows = [];
    if (snap.exists()) {
      snap.forEach((child) => {
        rows.push({ uid: child.key, ...(child.val() || {}) });
      });
    }
    rows.sort((a, b) => (b.appliedAt || 0) - (a.appliedAt || 0));
    return { data: rows };
  } catch (err) {
    return { error: friendlyError(err) };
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
    // Team accounts are certified forever.
    if (uid === BISTON_UID || uid === OFFICIAL_UID) return;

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
        `Warning: you no longer meet the Global certification requirements (${missing.join(
          ", "
        )}). Your badge will be removed in 7 days if the situation does not change.`
      );
      return;
    }

    const warnedAt = (warnSnap.val() && warnSnap.val().warnedAt) || 0;
    if (now - warnedAt >= GRACE_PERIOD_MS) {
      await remove(ref(db, `certifications/${uid}`));
      // Losing the badge also drops image/GIF banners -> simple colored banner
      await set(ref(db, `profils/${uid}/bannerUrl`), "").catch(() => {});
      await remove(warnRef).catch(() => {});
      refreshCertifications();
      await sendBotNotice(
        uid,
        "Your Global certification badge was removed: the requirements are no longer met. You can apply again once you meet them."
      );
    }
  } catch (err) {
  }
};

// Current Global tier: "gold" | "plus" | null. Written by staff only.
const getSubscriptionTier = async (user) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) return null;
    const snap = await get(ref(db, `postit/subscriptionTier/${uid}`));
    if (!snap.exists()) return null;
    const val = snap.val();
    return val === "gold" || val === "plus" ? val : null;
  } catch (err) {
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
    return null;
  }
};

const USERNAME_REGEX = IDENTIFIER_REGEX;

// Canonical form of an email address: sub-addressing ("+tag") is removed for
// every domain, and Gmail dots are removed too (Gmail ignores both).
export const normalizeEmail = (email) => {
  const clean = String(email || "").trim().toLowerCase();
  const at = clean.lastIndexOf("@");
  if (at <= 0) return clean;
  const local = clean.slice(0, at);
  let domain = clean.slice(at + 1);
  let base = local.split("+")[0];
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") base = base.replace(/\./g, "");
  if (!base) return clean;
  return base + "@" + domain;
};
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_ERROR =
  "Identifier must be 3-30 characters: lowercase letters, numbers, ., _ and - (no dot at the end)";

// Certification system: VIP badge is shown only when the user is flagged
// in the staff-only "certifications" node (certifications/{uid} === true).
const getUserBadge = async (uid) => {
  // Team accounts keep their badge permanently, whatever the
  // certifications node says.
  if (uid === OFFICIAL_UID) {
    return {
      id: "verified",
      name: "Official Global account",
      description: "Official Global team account",
      iconUrl: null,
      certified: true,
      tier: "verified",
    };
  }
  if (isCertifiedUid(uid)) {
    return {
      id: "verified",
      name: "Verified",
      description: "Verified account — official or public figure",
      iconUrl: null,
      certified: true,
      tier: "verified",
    };
  }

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
      name: tier === "verified" ? "Verified" : "Global Plus",
      description:
        tier === "verified"
          ? "Verified account — official or public figure"
          : "Global Plus member",
      iconUrl: null,
      certified: true,
      tier,
    };
  } catch (err) {
    return null;
  }
};

const signup = async (user, _retried = false) => {
  try {
    const { username, email, password, acceptedTerms, ageConfirmed } = user;

    if (!(email && password)) {
      return { error: "All input required" };
    }

    if (!acceptedTerms || !ageConfirmed) {
      return {
        error:
          "You must accept the Terms and Privacy Policy and confirm your age",
      };
    }

    let pseudo = String(username || "").trim().toLowerCase();

    // No username asked at signup: a free placeholder is generated and the
    // member chooses their real pseudo on the setup page.
    if (!pseudo) {
      const base = ("user" + Math.random().toString(36).slice(2, 7)).slice(0, 30);
      pseudo = base;
      let n = 0;
      while (!(await isPseudoAvailable(pseudo, null))) {
        n += 1;
        pseudo = (base.slice(0, 26) + n).slice(0, 30);
      }
    }

    if (!USERNAME_REGEX.test(pseudo)) {
      return { error: USERNAME_ERROR };
    }

    if (looksLikeUrl(pseudo)) {
      return { error: "Username cannot contain a URL" };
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

    if (!(await isPseudoAvailable(pseudo, null))) {
      return { error: "Username is already taken" };
    }

    // ewan+cruaud@gmail.com and ewan.cruaud@gmail.com are the same inbox as
    // ewan@gmail.com: normalize so nobody can create endless accounts.
    const normalizedEmail = normalizeEmail(email);

    if (filter.isProfane(pseudo)) {
      return { error: "Username cannot contain profanity" };
    }

    // Only count real account-creation attempts, not form typos.
    if (!_retried) {
      const rl = hitRateLimit("signup", 5, 10 * 60 * 1000);
      if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };
    }

    const cred = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      password
    );

    const uid = cred.user.uid;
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
      emailVerified: false,
      verificationExpiresAt: now + VERIFY_WINDOW_MS,
    };

    // The pseudo is claimed atomically first (the rules only allow creating
    // it for yourself), then the profile is written. Any failure rolls the
    // claim back and deletes the Auth account, so an interrupted signup can
    // never leave inconsistent data behind.
    const idKey = "wouaffIds/" + pseudoToKey(pseudo);
    const existingOwner = await uidForPseudo(pseudo);
    const allowTakeover = Boolean(
      existingOwner && (await isAbandonedClaim(existingOwner))
    );
    let claimed = false;
    try {
      // Same token-lag retry as the profile write below.
      let claim;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          claim = await runTransaction(ref(db, idKey), (current) =>
            current === null || (allowTakeover && current !== uid)
              ? uid
              : undefined
          );
          break;
        } catch (claimErr) {
          if (
            attempt === 1 ||
            !/permission_denied/i.test(claimErr.message || "")
          ) {
            throw claimErr;
          }
          await new Promise((resolve) => setTimeout(resolve, 800));
        }
      }
      if (!claim || !claim.committed || claim.snapshot.val() !== uid) {
        throw new Error("Username is already taken");
      }
      claimed = true;

      // The RTDB auth token can lag a few hundred ms behind the freshly
      // created Firebase Auth session -> retry once on permission_denied.
      const writeProfile = async () => {
        const updates = {};
        Object.keys(profile).forEach((key) => {
          updates["/profils/" + uid + "/" + key] = profile[key];
        });
        // Atomic: every field is written, or none.
        await update(ref(db), updates);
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
    } catch (initErr) {
      if (claimed) {
        await remove(ref(db, idKey)).catch(() => {});
      }
      try {
        await deleteUser(cred.user);
      } catch (cleanupErr) {
      }
      return { error: friendlyError(initErr) };
    }

    // The verification email is sent by the /verify-email screen once mounted,
    // so its result (including any Firebase error) is visible to the member
    // and never silently swallowed here.

    // Best-effort legal consent record: never block account creation.
    // Stored in a private, owner-only node (not in the public profile).
    try {
      await update(ref(db), {
        ["/postit/privateAccount/" + cred.user.uid + "/legalConsent"]: {
          terms: true,
          privacy: true,
          age: true,
          acceptedAt: now,
          version: "2026-12",
        },
        ["/profils/" + cred.user.uid + "/legalConsent"]: null,
      });
    } catch (consentErr) {
    }

    // Referral attribution: /join/<code> remembered the inviter's code.
    // Resolve it once and record who invited this new account.
    const rawInvite = getRememberedInvite();
    // Codes are uppercase alphanumeric: sanitize before using them in a path.
    const inviteCode = rawInvite
      ? String(rawInvite)
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 16)
      : null;
    if (inviteCode) {
      try {
        const readInviter = async () => {
          const snap = await get(
            ref(db, `postit/inviteCodes/codes/${inviteCode}`)
          );
          return snap.exists() ? snap.val() : null;
        };
        let inviterUid;
        try {
          inviterUid = await readInviter();
        } catch (readErr) {
          // RTDB auth can lag right after account creation: retry once.
          if (!/permission_denied/i.test((readErr && readErr.message) || "")) {
            throw readErr;
          }
          await new Promise((resolve) => setTimeout(resolve, 800));
          inviterUid = await readInviter();
        }
        if (
          typeof inviterUid === "string" &&
          /^[A-Za-z0-9_-]{1,128}$/.test(inviterUid) &&
          inviterUid !== cred.user.uid
        ) {
          await update(ref(db), {
            [`/postit/inviteCodes/attributions/${cred.user.uid}`]: {
              code: inviteCode,
              inviterUid,
              at: now,
            },
          });
          // Index for the inviter's referral list (readable by them only).
          try {
            await update(ref(db), {
              [`/postit/inviteCodes/referred/${inviterUid}/${cred.user.uid}`]:
                { code: inviteCode, at: now },
            });
          } catch (indexErr) {
          }
        }
        forgetInvite();
      } catch (inviteErr) {
      }
    }

    invalidateIdsCache();

    return buildSessionUser(cred.user, profile);
  } catch (err) {
    if (!_retried && err && err.code === "auth/email-already-in-use") {
      // Broken earlier flow may have left an Auth account without a usable
      // profile. If the password matches, recover instead of blocking.
      try {
        const normalized = normalizeEmail(String(user.email || ""));
        const raw = String(user.email || "").trim().toLowerCase();
        let existingCred;
        try {
          existingCred = await signInWithEmailAndPassword(auth, normalized, String(user.password || ""));
        } catch (e2) {
          if (normalized !== raw && e2 && e2.code === "auth/invalid-credential") {
            existingCred = await signInWithEmailAndPassword(auth, raw, String(user.password || ""));
          } else {
            throw e2;
          }
        }
        const existingProfile = await fetchProfile(existingCred.user.uid).catch(() => null);
        if (!existingProfile || !existingProfile.pseudo) {
          // Orphaned auth account: remove it, then retry signup cleanly.
          await deleteUser(existingCred.user).catch(async () => {
            await signOut(auth).catch(() => {});
          });
          if (!auth.currentUser) {
            return await signup(user, true);
          }
          // Could not delete; fall through to normal error.
          await signOut(auth).catch(() => {});
          return { error: friendlyError(err) };
        }
        // Real account exists and password matches: sign them in.
        await logSecurityEvent(existingCred.user.uid, "login").catch(() => {});
        return buildSessionUser(existingCred.user, existingProfile);
      } catch (_recoverErr) {
        return { error: friendlyError(err) };
      }
    }
    return { error: friendlyError(err) };
  }
};

const login = async (user) => {
  try {
    const { email, password } = user;

    if (!(email && password)) {
      return { error: "All input required" };
    }

    const rl = hitRateLimit("login", 8, 5 * 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    // Sign in with the canonical email, but keep older alias accounts
    // (created before the normalization) working.
    const normalized = normalizeEmail(email);
    const raw = email.trim().toLowerCase();
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, normalized, password);
    } catch (signErr) {
      if (
        normalized !== raw &&
        signErr.code === "auth/invalid-credential"
      ) {
        cred = await signInWithEmailAndPassword(auth, raw, password);
      } else {
        throw signErr;
      }
    }

    const profile = await fetchProfile(cred.user.uid);

    if (!profile || !profile.pseudo) {
      return { error: "User profile not found" };
    }

    await logSecurityEvent(cred.user.uid, "login");
    return buildSessionUser(cred.user, profile);
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

// Google sign-in. A first-time Google user gets a minimal profile (free
// pseudo) and is then sent to the setup page, like a new signup.
const loginWithGoogle = async () => {
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const authUser = cred.user;
    const uid = authUser.uid;

    let profile = await fetchProfile(uid).catch(() => null);

    if (!profile || !profile.pseudo) {
      const base = cleanIdentifierInput(
        authUser.displayName || (authUser.email || "").split("@")[0] || "user"
      ).slice(0, 26);
      const rootName =
        base.length >= 3 ? base : ("user" + uid.slice(0, 4)).toLowerCase();
      // Claim the pseudo atomically (the rules only allow creating it for
      // yourself), retrying on a collision or on RTDB token lag after the
      // fresh Google sign-in, then write the profile. If the profile fails
      // the claim is rolled back so the pseudo is never left orphaned.
      // Generate distinct, valid candidates (root, root1, root2, …).
      const makeCandidate = (n) => {
        const suffix = n > 0 ? String(n) : "";
        return (rootName.slice(0, 30 - suffix.length) + suffix).slice(0, 30);
      };
      let candidate = makeCandidate(0);
      let claimedKey = null;
      let tokenRetried = false;
      for (let attempt = 0; attempt < 10 && !claimedKey; attempt++) {
        candidate = makeCandidate(attempt);
        const key = "wouaffIds/" + pseudoToKey(candidate);
        if (!(await isPseudoAvailable(candidate, uid))) continue;
        const existingOwner = await uidForPseudo(candidate);
        const allowTakeover = Boolean(
          existingOwner &&
            existingOwner !== uid &&
            (await isAbandonedClaim(existingOwner))
        );
        let claim;
        try {
          claim = await runTransaction(ref(db, key), (current) =>
            current === null || (allowTakeover && current !== uid)
              ? uid
              : undefined
          );
        } catch (claimErr) {
          const denied = /permission_denied/i.test(
            (claimErr && claimErr.message) || ""
          );
          if (denied && !tokenRetried) {
            tokenRetried = true;
            await new Promise((resolve) => setTimeout(resolve, 800));
            attempt -= 1;
            continue;
          }
          if (denied) continue;
          throw claimErr;
        }
        if (claim.committed && claim.snapshot.val() === uid) {
          claimedKey = key;
        }
      }
      if (!claimedKey) {
        // Never leave a signed-in Google user with no profile: they would be
        // stuck on every subsequent login.
        await signOut(auth).catch(() => {});
        return { error: "Could not create your profile. Try again." };
      }
      const now = Date.now();
      // Use the Google profile picture as the starting avatar when it is a
      // normal https URL (the database rules only accept https).
      const googleAvatar = /^https:\/\//i.test(authUser.photoURL || "")
        ? authUser.photoURL
        : "";
      const profileUpdates = {
        [`/profils/${uid}/pseudo`]: candidate,
        [`/profils/${uid}/wouaffId`]: "@" + candidate,
        [`/profils/${uid}/bio`]: "",
        [`/profils/${uid}/avatarUrl`]: googleAvatar,
        [`/profils/${uid}/status`]: "offline",
        [`/profils/${uid}/createdAt`]: now,
        [`/profils/${uid}/lastSeen`]: now,
        [`/profils/${uid}/emailVerified`]: false,
        [`/profils/${uid}/verificationExpiresAt`]: now + VERIFY_WINDOW_MS,
      };
      try {
        try {
          await update(ref(db), profileUpdates);
        } catch (writeErr) {
          if (!/permission_denied/i.test((writeErr && writeErr.message) || "")) {
            throw writeErr;
          }
          await new Promise((resolve) => setTimeout(resolve, 800));
          await update(ref(db), profileUpdates);
        }
      } catch (profileErr) {
        await remove(ref(db, claimedKey)).catch(() => {});
        await signOut(auth).catch(() => {});
        return { error: friendlyError(profileErr) };
      }
      // Same legal consent record as a normal signup (best effort, private).
      try {
        await update(ref(db), {
          [`/postit/privateAccount/${uid}/legalConsent`]: {
            terms: true,
            privacy: true,
            age: true,
            acceptedAt: now,
            version: "2026-12",
          },
          [`/profils/${uid}/legalConsent`]: null,
        });
      } catch (consentErr) {
      }
      invalidateProfileCache(uid);
      profile = await fetchProfile(uid);
    }

    const sessionUser = buildSessionUser(authUser, profile);
    loginUser(sessionUser);
    await logSecurityEvent(uid, "login");
    return { ...sessionUser, onboarded: profile.onboarded === true };
  } catch (err) {
    if (
      err &&
      (err.code === "auth/popup-closed-by-user" ||
        err.code === "auth/cancelled-popup-request")
    ) {
      return { cancelled: true };
    }
    if (err && err.code === "auth/popup-blocked") {
      return {
        error: "The Google window was blocked. Allow pop-ups and try again.",
      };
    }
    if (
      err &&
      (err.code === "auth/account-exists-with-different-credential" ||
        err.code === "auth/email-already-in-use")
    ) {
      return {
        error:
          "This email already has an account. Log in with your password.",
      };
    }
    return { error: friendlyError(err) };
  }
};

const resetPassword = async (email) => {
  try {
    const rl = hitRateLimit("resetPassword", 3, 10 * 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      return { error: "Enter a valid email address first" };
    }

    const normalized = normalizeEmail(email);
    const raw = email.trim().toLowerCase();
    try {
      await sendPasswordResetEmail(auth, normalized);
    } catch (resetErr) {
      if (normalized !== raw && resetErr.code === "auth/user-not-found") {
        await sendPasswordResetEmail(auth, raw);
      } else {
        throw resetErr;
      }
    }
    // Always succeed-looking: don't reveal whether the email exists
    return { success: true };
  } catch (err) {
    if (err && err.code === "auth/too-many-requests") {
      return { error: "Too many attempts, try again later" };
    }
    return { error: friendlyError(err) };
  }
};

const getUser = async (params) => {
  try {
    const pseudo = String(params.id || "").trim().toLowerCase();

    const uid = await uidForPseudo(pseudo);

    if (!uid) {
      return { error: "User does not exist" };
    }

    const profile = await fetchProfile(uid);

    if (!profile) {
      return { error: "User does not exist" };
    }

    const moderation = await getModerationStatus(uid);
    const user = { ...profileToUser(uid, profile), ...moderation };

    const viewer = isLoggedIn();
    const viewerUid = viewer && (viewer.userId || viewer._id);

    // A private profile is only readable by its owner and its followers.
    // Enforce it in the API too so a restricted viewer never receives the
    // hidden posts (the profile page already shows a lock).
    let relationship = RELATIONSHIP_NONE;
    if (user.privacy.privateProfile && viewerUid) {
      relationship = await getRelationship(viewerUid, uid);
    }
    // Staff keep moderation access to every profile.
    const staff =
      user.privacy.privateProfile && viewerUid
        ? await isStaff(viewerUid)
        : false;
    const restricted =
      user.privacy.privateProfile &&
      !staff &&
      !canViewProfile(user.privacy, relationship);

    const followCounts = await getFollowCounts(uid);
    const badge = await getUserBadge(uid);

    if (restricted) {
      return {
        user: { ...user, badge },
        followCounts,
        posts: { count: 0, likeCount: 0, data: [] },
        restricted: true,
      };
    }

    const posts = (await getAllPosts())
      .filter((post) => post.posterId === uid)
      .map((p) => postToJSON(p.id, p))
      .sort((a, b) => b.createdAt - a.createdAt);

    let likeCount = 0;
    posts.forEach((post) => {
      likeCount += post.likeCount || 0;
    });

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
    return { error: friendlyError(err) };
  }
};

const getRandomUsers = async (query) => {
  try {
    let { size } = query || {};
    size = parseInt(size) || 5;

    const users = idsToUsers(await getWouaffIds(), await getPrivateUids());

    // Fisher-Yates shuffle, then take `size`
    for (let i = users.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [users[i], users[j]] = [users[j], users[i]];
    }

    return users.slice(0, Math.min(size, users.length));
  } catch (err) {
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

    const candidates = idsToUsers(await getWouaffIds(), await getPrivateUids());

    const allPosts = await getAllPosts();
    const ranked = await rankUsersForUser(candidates, user.userId, allPosts);
    const suggestions = ranked.slice(0, Math.min(size, ranked.length));

    return suggestions.length ? suggestions : getRandomUsers(query);
  } catch (err) {
    return getRandomUsers(query);
  }
};

// Profiles the logged-in user follows, most recently followed first.
const getFollowingUsers = async () => {
  try {
    const user = isLoggedIn();
    if (!user || !user.userId) return [];

    const snap = await get(ref(db, `postit/follows/${user.userId}`));
    if (!snap.exists()) return [];

    const byUid = {};
    idsToUsers(await getWouaffIds(), await getPrivateUids()).forEach((u) => {
      byUid[u.userId] = u;
    });

    const followed = [];
    snap.forEach((child) => {
      const u = byUid[child.key];
      if (u) followed.push({ ...u, createdAt: (child.val() || {}).createdAt || 0 });
    });
    followed.sort((a, b) => b.createdAt - a.createdAt);
    return followed;
  } catch (err) {
    return [];
  }
};

const searchUsers = async (query) => {
  try {
    const q = (query || "").toLowerCase().trim();
    if (!q) return [];

    const users = idsToUsers(
      await getWouaffIds(),
      await getPrivateUids()
    ).filter((user) => user.username.toLowerCase().includes(q));

    return users.slice(0, 20);
  } catch (err) {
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
        if (looksLikeUrl(newPseudo)) {
          return { error: "Username cannot contain a URL" };
        }

        if (!(await isPseudoAvailable(newPseudo, uid))) {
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
      const raw = data.avatarUrl.trim();
      if (raw && !/^https?:\/\//i.test(raw)) {
        return { error: "Avatar URL must start with https://" };
      }
      updates["/profils/" + uid + "/avatarUrl"] = raw.replace(/^http:\/\//i, "https://");
    }

    if (typeof data.bannerUrl === "string") {
      const raw = data.bannerUrl.trim();
      if (raw && !/^https?:\/\//i.test(raw)) {
        return { error: "Banner URL must start with https://" };
      }
      updates["/profils/" + uid + "/bannerUrl"] = raw.replace(/^http:\/\//i, "https://");
    }

    if (typeof data.bannerColor === "string") {
      const bannerColor = data.bannerColor.trim();
      if (bannerColor && !/^#[0-9a-fA-F]{3,8}$/.test(bannerColor)) {
        return { error: "Banner color must be a valid hex color" };
      }
      updates["/profils/" + uid + "/bannerColor"] = bannerColor;
    }

    if (typeof data.biography === "string") {
      if (looksLikeUrl(data.biography)) {
        return { error: "Links are not allowed in the bio" };
      }
      if (filter.isProfane(data.biography)) {
        return { error: "Biography cannot contain profanity" };
      }
      updates["/profils/" + uid + "/bio"] = filter.clean(data.biography);
    }

    if (typeof data.city === "string") {
      const city = data.city.trim();
      if (city.length > 80) {
        return { error: "City cannot be longer than 80 characters" };
      }
      updates["/profils/" + uid + "/city"] = city;
    }

    if (typeof data.country === "string") {
      const country = data.country.trim();
      if (country && !COUNTRIES.includes(country)) {
        return { error: "Please choose a valid country" };
      }
      updates["/profils/" + uid + "/country"] = country;
    }

    if (typeof data.website === "string") {
      const website = normalizeWebsite(data.website);
      if (!website.ok) {
        return { error: "Website must be a valid URL (e.g. https://example.com)" };
      }
      updates["/profils/" + uid + "/website"] = website.url;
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
    return { error: friendlyError(err) };
  }
};

// Privacy & visibility settings (stored at /profils/{uid}/privacy).
const updatePrivacy = async (user, privacy) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) {
      return { error: "Not logged in" };
    }

    const next = normalizePrivacy(privacy);
    await update(ref(db, "profils/" + uid + "/privacy"), next);

    // Keep the private-accounts index in sync (used to show locks in lists).
    await set(
      ref(db, "postit/privateUids/" + uid),
      next.privateProfile ? true : null
    );
    invalidatePrivateUids();

    // Activity visibility follows the setting immediately.
    if (!next.showActivity) {
      await update(ref(db, "profils/" + uid), {
        status: "offline",
        lastSeen: 0,
      });
    } else {
      await update(ref(db, "profils/" + uid), {
        status: "online",
        lastSeen: Date.now(),
      });
    }

    invalidateProfileCache(uid);
    return { success: true, privacy: next };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

// GDPR right to erasure: removes the profile, posts, comments, likes,
// follows and the Firebase Auth account itself.
const setPinnedPost = async (user, postId) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) return { error: "Not logged in" };
    const target = ref(db, `profils/${uid}/pinnedPost`);
    if (postId) {
      await set(target, postId);
    } else {
      await remove(target);
    }
    invalidateProfileCache(uid);
    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

// Firebase Auth requires a recent login to call deleteUser(). Refreshing the
// session BEFORE deleting any data avoids a half-deleted account (and keeps
// the email usable again immediately once the account is removed).
const ensureFreshAuthSession = async (allowPopup = true) => {
  const current = auth.currentUser;
  if (!current) return { ok: false, error: "Invalid user session" };
  const lastLogin = Number(current.metadata && current.metadata.lastLoginAt);
  if (!lastLogin || Date.now() - lastLogin < 4 * 60 * 1000) {
    return { ok: true };
  }
  const isGoogle = (current.providerData || []).some(
    (p) => p.providerId === "google.com"
  );
  if (allowPopup && isGoogle) {
    try {
      await reauthenticateWithPopup(current, new GoogleAuthProvider());
      return { ok: true };
    } catch (err) {
      if (err && err.code === "auth/popup-closed-by-user") {
        return { ok: false, error: "Google confirmation was cancelled" };
      }
    }
  }
  return {
    ok: false,
    error: "For security, please log out, log back in, then delete your account",
  };
};

const deleteAccount = async (user) => {
  try {
    const uid = user && (user.userId || user._id);
    if (!uid) {
      return { error: "Not logged in" };
    }

    // Security: ensure we have a valid user ID and the session is recent.
    // Check this before wiping RTDB so a stale session never leaves data
    // deleted while the Auth account (and its email) still exists.
    if (!auth.currentUser || auth.currentUser.uid !== uid) {
      return { error: "Invalid user session" };
    }
    const fresh = await ensureFreshAuthSession();
    if (!fresh.ok) return { error: fresh.error };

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
    const allViewsSnap = await get(ref(db, `${P}/postViews`)).catch(() => null);
    const viewRemovals = [];
    if (allViewsSnap && allViewsSnap.exists()) {
      allViewsSnap.forEach((postSnap) => {
        if (postSnap.hasChild(uid)) {
          viewRemovals.push(remove(ref(db, `${P}/postViews/${postSnap.key}/${uid}`)));
        }
      });
    }
    await Promise.all(viewRemovals);

    // 5b. Leave no trace in conversations: remove this user's own messages
    // (never the other participant's) and their per-chat presence keys.
    // userChats must be read before it is deleted below.
    const chatCleanup = [];
    try {
      const chatSnap = await get(ref(db, `${P}/userChats/${uid}`));
      const chatIds = [];
      if (chatSnap.exists()) {
        chatSnap.forEach((child) => {
          chatIds.push(child.key);
        });
      }
      for (const chatId of chatIds) {
        if (!chatId.includes(uid)) continue;
        const msgsSnap = await get(ref(db, `chats/${chatId}/msgs`));
        if (msgsSnap.exists()) {
          msgsSnap.forEach((child) => {
            if ((child.val() || {}).from === uid) {
              chatCleanup.push(
                remove(ref(db, `chats/${chatId}/msgs/${child.key}`))
              );
            }
          });
        }
        chatCleanup.push(remove(ref(db, `chats/${chatId}/typing/${uid}`)));
        chatCleanup.push(remove(ref(db, `chats/${chatId}/lastRead/${uid}`)));
        chatCleanup.push(remove(ref(db, `chats/${chatId}/delivered/${uid}`)));
      }
      if (chatCleanup.length) await Promise.all(chatCleanup);
    } catch (chatErr) {
      // best‑effort: continue with the rest of the cleanup
    }

    // Invite codes are indexed both ways -> resolve before deleting.
    const inviteSnap = await get(
      ref(db, `${P}/inviteCodes/byUid/${uid}`)
    ).catch(() => null);
    const inviteCode =
      inviteSnap && inviteSnap.exists() ? inviteSnap.val() : null;

    // If this account was invited by someone, remove it from their list.
    const attributionSnap = await get(
      ref(db, `${P}/inviteCodes/attributions/${uid}`)
    ).catch(() => null);
    const inviterUid =
      attributionSnap && attributionSnap.exists()
        ? (attributionSnap.val() || {}).inviterUid
        : null;

    const currentProfile = await fetchProfile(uid).catch(() => null);
    const pseudoKeys = [
      ...new Set(
        [user.username, currentProfile && currentProfile.pseudo]
          .filter(Boolean)
          .map(pseudoToKey)
      ),
    ];

    const cleanupPaths = [
      `profils/${uid}`,
      ...pseudoKeys.map((key) => `wouaffIds/${key}`),
      `postit/pubkeys/${uid}`,
      `postit/pubkeyHistory/${uid}`,
      `postit/e2eKeys/${uid}`,
      `postit/hiddenChats/${uid}`,
      `postit/userChats/${uid}`,
      `postit/privateUids/${uid}`,
      `postit/savedPosts/${uid}`,
      `postit/notifications/${uid}`,
      `postit/pushTokens/${uid}`,
      `postit/inviteCodes/byUid/${uid}`,
      `postit/inviteCodes/attributions/${uid}`,
      `postit/certificationRequests/${uid}`,
      `postit/certWarnings/${uid}`,
      `postit/subscriptionTier/${uid}`,
      `postit/userReposts/${uid}`,
    ];
    if (inviteCode) cleanupPaths.push(`postit/inviteCodes/codes/${inviteCode}`);
    if (inviterUid) {
      cleanupPaths.push(`postit/inviteCodes/referred/${inviterUid}/${uid}`);
    }

    await Promise.all(
      cleanupPaths.map((path) =>
        remove(ref(db, path)).catch(() => {})
      )
    );

    // 6. Delete the Firebase Auth account itself so the email is released
    // and can be used again for a new account.
    localStorage.removeItem("user");
    try {
      await deleteUser(auth);
    } catch (delErr) {
      if (delErr && delErr.code === "auth/requires-recent-login") {
        const again = await ensureFreshAuthSession();
        if (again.ok) {
          await deleteUser(auth);
        } else {
          await signOut(auth).catch(() => {});
          return { error: again.error };
        }
      } else {
        throw delErr;
      }
    }

    return { success: true };
  } catch (err) {
    if (err && err.code === "auth/requires-recent-login") {
      return {
        error:
          "For security, please log out, log back in, then delete your account",
      };
    }
    return { error: friendlyError(err) };
  }
};

// Called when an unverified account reaches its 24h deadline: remove the
// Firebase Auth user and its public data, freeing the identifier for others.
const purgeUnverifiedAccount = async () => {
  const user = auth.currentUser;
  if (!user) return { success: true };
  const uid = user.uid;
  try {
    // Automatic purge: never open a popup without a user gesture.
    const fresh = await ensureFreshAuthSession(false);
    if (!fresh.ok) {
      await signOut(auth).catch(() => {});
      localStorage.removeItem("user");
      return { success: false, error: fresh.error };
    }
    const profile = await fetchProfile(uid).catch(() => null);
    const pseudo = profile && profile.pseudo;
    let claimStillOurs = false;
    if (pseudo) {
      const owner = await uidForPseudo(pseudo).catch(() => null);
      claimStillOurs = owner === uid;
    }

    const paths = [
      `profils/${uid}`,
      `postit/pubkeys/${uid}`,
      `postit/pubkeyHistory/${uid}`,
      `postit/e2eKeys/${uid}`,
      `postit/privateUids/${uid}`,
      `postit/notifications/${uid}`,
      `postit/pushTokens/${uid}`,
      `postit/inviteCodes/byUid/${uid}`,
      `postit/inviteCodes/attributions/${uid}`,
      `postit/certificationRequests/${uid}`,
      `postit/subscriptionTier/${uid}`,
    ];
    if (claimStillOurs && pseudo) {
      paths.push(`wouaffIds/${pseudoToKey(pseudo)}`);
    }
    await Promise.all(paths.map((path) => remove(ref(db, path)).catch(() => {})));
    try {
      await deleteUser(user);
    } catch (e) {
      // Retry after re-authentication when possible, otherwise at least end
      // the session so the user isn't locked into an abandoned email.
      const again = await ensureFreshAuthSession(false).catch(() => ({ ok: false }));
      if (again.ok) await deleteUser(user).catch(() => {});
      await signOut(auth).catch(() => {});
    }
    localStorage.removeItem("user");
    return { success: true };
  } catch (err) {
    await signOut(auth).catch(() => {});
    localStorage.removeItem("user");
    return { success: false, error: friendlyError(err) };
  }
};

export {
  signup,
  login,
  loginWithGoogle,
  resetPassword,
  getUser,
  getRandomUsers,
  getRecommendedUsers,
  getFollowingUsers,
  searchUsers,
  updateUser,
  updatePrivacy,
  setPinnedPost,
  deleteAccount,
  purgeUnverifiedAccount,
  applyForCertification,
  reviewCertificationRequest,
  revokeCertification,
  setCertificationDirect,
  checkCertificationHealth,
  getCertificationRequest,
  getCertificationRequestsList,
  getSubscriptionTier,
  setUserSuspension,
  setUserBan,
  warnUser,
  notifyModerationAction,
  setUserRestriction,
};
