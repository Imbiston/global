import { onAuthStateChanged, signOut } from "firebase/auth";
import { ref, get, set } from "firebase/database";
import { Filter } from "bad-words";
import { auth, db } from "../firebase";
import { ensureMyKeyPair } from "./e2e";
import { normalizePrivacy } from "./privacy";
import { cacheTranslationLang } from "./translationPrefs";
import { logSecurityEvent } from "../api/securityLog";

export const filter = new Filter({ placeHolder: "X" });

// Official Global account (@Global bot) — gets the site logo as avatar
// and a permanent Gold badge.
export const OFFICIAL_UID = "go4lqjbzYNatYMv5AISH4CcqQcQ2";
export const OFFICIAL_USERNAME = "global";
// The account may still be stored as "Global" until its profile is renamed.
export const OFFICIAL_USERNAMES = ["global", "Global"];
export const isOfficialUsername = (username) =>
  OFFICIAL_USERNAMES.includes(
    String(username || "")
      .replace(/^@/, "")
      .toLowerCase()
  );
// Staff member who reviews certification requests (@biston)
export const BISTON_UID = "qd4gkWxA2Nevp08DGqLl99GkXN23";
// Team member certified for life as well (@yog)
export const YOG_UID = "iqq3aP5UGlT8vhyu0ZN59vf78Ks2";

// Accounts certified for life: blue Verified badge, never the gold Business
// one. They also receive the built-in invitation from @global.
export const CERTIFIED_UIDS = [BISTON_UID, YOG_UID];
export const CERTIFIED_USERNAMES = ["biston", "yog"];
export const isCertifiedUid = (uid) =>
  !!uid && CERTIFIED_UIDS.includes(uid);
export const isCertifiedUsername = (name) =>
  CERTIFIED_USERNAMES.includes(
    String(name || "").replace(/^@/, "").toLowerCase()
  );

// Firebase RTDB keys cannot contain "." — encode it in pseudo index keys
// so usernames like "foo.bar" don't corrupt the usernames paths.
// "%" is not allowed in usernames, so this encoding is unambiguous.
export const pseudoToKey = (pseudo) =>
  "@" + String(pseudo || "").toLowerCase().replace(/\./g, "%2E");

export const keyToPseudo = (key) => {
  const k = String(key || "");
  return (k.startsWith("@") ? k.slice(1).replace(/%2E/g, ".") : k).toLowerCase();
};

const USER_KEY = "user";

const isLoggedIn = () => {
  return JSON.parse(localStorage.getItem(USER_KEY));
};

const loginUser = (user) => {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

const logoutUser = async () => {
  const stored = isLoggedIn();
  localStorage.removeItem(USER_KEY);
  if (stored && stored.userId) {
    // Log before clearing session (best effort).
    logSecurityEvent(stored.userId, "logout").catch(() => {});
    // Only publish an offline/last-seen update when the member allows
    // activity sharing (otherwise logging out would leak their last seen).
    try {
      const profile = await fetchProfile(stored.userId);
      const showActivity = !(profile && profile.privacy && profile.privacy.showActivity === false);
      if (showActivity) {
        await Promise.all([
          set(ref(db, "profils/" + stored.userId + "/status"), "offline").catch(
            () => {}
          ),
          set(
            ref(db, "profils/" + stored.userId + "/lastSeen"),
            Date.now()
          ).catch(() => {}),
        ]);
      } else {
        await set(
          ref(db, "profils/" + stored.userId + "/status"),
          "offline"
        ).catch(() => {});
      }
    } catch (err) {
      // A failed presence update must never block signing out.
    }
  }
  signOut(auth).catch(() => {});
};

// Profiles are read constantly (avatars, conversations, suggestions) —
// cache them briefly so we don't hit RTDB for the same profile repeatedly.
const PROFILE_TTL = 30 * 1000;
const profileCache = new Map();

const fetchProfile = async (uid) => {
  const cached = profileCache.get(uid);
  if (cached && Date.now() - cached.time < PROFILE_TTL) {
    return cached.profile;
  }

  const snap = await get(ref(db, "profils/" + uid));
  const profile = snap.exists() ? snap.val() : null;
  // Never cache a missing profile: right after signup it is written a few
  // hundred ms later, and caching `null` would hide it for the whole TTL.
  if (profile) {
    profileCache.set(uid, { profile, time: Date.now() });
    if (profileCache.size > 200) {
      profileCache.delete(profileCache.keys().next().value);
    }
  }
  return profile;
};

const invalidateProfileCache = (uid) => {
  if (uid) profileCache.delete(uid);
};

// Map a Wouaff profile document to the shape the app expects
const profileToUser = (uid, profile) => ({
  _id: uid,
  userId: uid,
  username: String(profile.pseudo || profile.wouaffId || uid).toLowerCase().replace(/^@/, ""),
  pseudo: profile.pseudo ? String(profile.pseudo).toLowerCase() : profile.pseudo,
  biography: profile.bio || "",
  city: profile.city || "",
  country: profile.country || "",
  website: profile.website || "",
  contactEmail: profile.contactEmail || "",
  avatarUrl: profile.avatarUrl || "",
  bannerUrl: profile.bannerUrl || "",
  bannerColor: profile.bannerColor || "",
  status: profile.status || "offline",
  lastSeen: profile.lastSeen || 0,
  isAdmin: !!profile.isAdmin,
  suspended: profile.suspended === true,
  suspendedReason: profile.suspendedReason || "",
  suspendedAt: profile.suspendedAt || 0,
  banned: profile.banned === true,
  bannedReason: profile.bannedReason || "",
  bannedAt: profile.bannedAt || 0,
  createdAt: profile.createdAt || 0,
  privacy: normalizePrivacy(profile.privacy),
});

const buildSessionUser = (authUser, profile) => ({
  token: "",
  userId: authUser.uid,
  _id: authUser.uid,
  username: String(profile.pseudo || profile.wouaffId || authUser.uid).toLowerCase().replace(/^@/, ""),
  pseudo: profile.pseudo ? String(profile.pseudo).toLowerCase() : profile.pseudo,
  email: profile.email || authUser.email || "",
  isAdmin: !!profile.isAdmin,
  suspended: profile.suspended === true,
  banned: profile.banned === true,
});

const restoreSession = () => {
  onAuthStateChanged(auth, async (authUser) => {
    if (!authUser) {
      localStorage.removeItem(USER_KEY);
      return;
    }

    let profile = await fetchProfile(authUser.uid).catch(() => null);

    // Signup and Google sign-in fire onAuthStateChanged BEFORE they write
    // profils/{uid}. Never sign out a freshly created account just because
    // its profile is not there yet — that destroyed the session, cancelled
    // the verification email and left orphan accounts behind.
    const createdAt =
      authUser.metadata && Date.parse(authUser.metadata.creationTime);
    const isFresh =
      Number.isFinite(createdAt) && Date.now() - createdAt < 60 * 1000;
    if (!profile && isFresh) {
      for (let i = 0; i < 10 && !profile; i++) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        profile = await fetchProfile(authUser.uid).catch(() => null);
      }
    }

    if (!profile || !profile.pseudo) {
      // Unverified accounts are held by EmailVerificationGate (and purged
      // automatically after 24h): keep the session so they can verify.
      if (authUser.emailVerified === false || isFresh) return;
      await signOut(auth);
      localStorage.removeItem(USER_KEY);
      return;
    }

    const sessionUser = buildSessionUser(authUser, profile);
    const stored = isLoggedIn();
    if (!stored || stored.userId !== sessionUser.userId) {
      loginUser(sessionUser);
    }

    // Keep the translation preference in sync with the profile.
    if (profile.translateLang) {
      cacheTranslationLang(profile.translateLang);
    } else {
      get(ref(db, `postit/privateAccount/${authUser.uid}/translateLang`))
        .then((snap) => {
          if (snap.exists()) cacheTranslationLang(snap.val());
        })
        .catch(() => {});
    }

    // Respect the "show activity" privacy setting: no online/last seen
    // writes when the user chose to hide their activity or hasn't verified yet.
    if (
      authUser.emailVerified !== false &&
      (!profile.privacy || profile.privacy.showActivity !== false)
    ) {
      set(ref(db, "profils/" + authUser.uid + "/status"), "online").catch(
        () => {}
      );
      set(ref(db, "profils/" + authUser.uid + "/lastSeen"), Date.now()).catch(
        () => {}
      );
    }

    ensureMyKeyPair(authUser.uid);
  });
};

// Official team accounts — always staff, no DB flag needed.
// Biston reviews certification requests, Global is the bot.
const STAFF_UIDS = new Set([BISTON_UID, OFFICIAL_UID]);

// Staff flag: built-in team accounts, staff/{uid} === true in RTDB,
// or profile.isAdmin. Cached per session.
const staffCache = new Map();
const isStaff = async (uid) => {
  if (!uid) return false;
  if (STAFF_UIDS.has(uid)) return true;
  if (staffCache.has(uid)) return staffCache.get(uid);
  try {
    const [snap, profile] = await Promise.all([
      get(ref(db, "staff/" + uid)),
      fetchProfile(uid),
    ]);
    const val =
      (snap.exists() && snap.val() === true) || !!(profile && profile.isAdmin);
    staffCache.set(uid, val);
    return val;
  } catch (err) {
    return false;
  }
};

export {
  isLoggedIn,
  isStaff,
  loginUser,
  logoutUser,
  restoreSession,
  fetchProfile,
  invalidateProfileCache,
  profileToUser,
  buildSessionUser,
};
