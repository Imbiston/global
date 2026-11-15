import { onAuthStateChanged, signOut } from "firebase/auth";
import { ref, get, set } from "firebase/database";
import { Filter } from "bad-words";
import { auth, db } from "../firebase";
import { ensureMyKeyPair } from "./e2e";

export const filter = new Filter({ placeHolder: "X" });

// Official Colibri account (@colibri bot) — gets the site logo as avatar
// and a special "official" badge.
export const OFFICIAL_UID = "go4lqjbzYNatYMv5AISH4CcqQcQ2";
export const OFFICIAL_USERNAME = "colibri";
// Staff member who reviews certification requests (@biston)
export const BISTON_UID = "qd4gkWxA2Nevp08DGqLl99GkXN23";

// Firebase RTDB keys cannot contain "." — encode it in pseudo index keys
// so usernames like "foo.bar" don't corrupt the wouaffIds paths.
// "%" is not allowed in usernames, so this encoding is unambiguous.
export const pseudoToKey = (pseudo) =>
  "@" + String(pseudo || "").replace(/\./g, "%2E");

export const keyToPseudo = (key) => {
  const k = String(key || "");
  return k.startsWith("@") ? k.slice(1).replace(/%2E/g, ".") : k;
};

const USER_KEY = "user";

const isLoggedIn = () => {
  return JSON.parse(localStorage.getItem(USER_KEY));
};

const loginUser = (user) => {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

const logoutUser = () => {
  const stored = isLoggedIn();
  if (stored && stored.userId) {
    set(ref(db, "profils/" + stored.userId + "/status"), "offline").catch(
      () => {}
    );
    set(ref(db, "profils/" + stored.userId + "/lastSeen"), Date.now()).catch(
      () => {}
    );
  }
  localStorage.removeItem(USER_KEY);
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
  profileCache.set(uid, { profile, time: Date.now() });
  if (profileCache.size > 200) {
    profileCache.delete(profileCache.keys().next().value);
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
  username: profile.pseudo || profile.wouaffId || uid,
  pseudo: profile.pseudo,
  biography: profile.bio || "",
  interests: profile.interests || "",
  avatarUrl: profile.avatarUrl || "",
  status: profile.status || "offline",
  lastSeen: profile.lastSeen || 0,
  isAdmin: !!profile.isAdmin,
  createdAt: profile.createdAt || 0,
});

const buildSessionUser = (authUser, profile) => ({
  token: "",
  userId: authUser.uid,
  _id: authUser.uid,
  username: profile.pseudo || profile.wouaffId || authUser.uid,
  pseudo: profile.pseudo,
  email: profile.email || authUser.email || "",
  interests: profile.interests || "",
  isAdmin: !!profile.isAdmin,
});

const restoreSession = () => {
  onAuthStateChanged(auth, async (authUser) => {
    if (!authUser) {
      localStorage.removeItem(USER_KEY);
      return;
    }

    const profile = await fetchProfile(authUser.uid);
    if (!profile || !profile.pseudo) {
      await signOut(auth);
      localStorage.removeItem(USER_KEY);
      return;
    }

    const sessionUser = buildSessionUser(authUser, profile);
    const stored = isLoggedIn();
    if (!stored || stored.userId !== sessionUser.userId) {
      loginUser(sessionUser);
    }

    set(ref(db, "profils/" + authUser.uid + "/status"), "online").catch(
      () => {}
    );
    set(ref(db, "profils/" + authUser.uid + "/lastSeen"), Date.now()).catch(
      () => {}
    );

    ensureMyKeyPair(authUser.uid);
  });
};

// Official team accounts — always staff, no DB flag needed.
// Biston reviews certification requests, colibri is the bot.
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
