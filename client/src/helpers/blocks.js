import { ref, get, set, remove } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "./authHelper";

// Per-account block/mute lists, cached for the session:
//   /postit/blocks/{uid}/{targetUid} = true
//   /postit/mutes/{uid}/{targetUid}  = true
// The lists are private (owner-only rules).
let cache = null;

const load = async (force = false) => {
  const user = isLoggedIn();
  if (!user || !user.userId) {
    return { uid: null, blocked: new Set(), muted: new Set() };
  }
  if (cache && cache.uid === user.userId && !force) return cache;

  const [blockedSnap, mutedSnap] = await Promise.all([
    get(ref(db, `postit/blocks/${user.userId}`)).catch(() => null),
    get(ref(db, `postit/mutes/${user.userId}`)).catch(() => null),
  ]);
  const blocked = new Set();
  const muted = new Set();
  if (blockedSnap && blockedSnap.exists()) {
    blockedSnap.forEach((child) => {
      blocked.add(child.key);
    });
  }
  if (mutedSnap && mutedSnap.exists()) {
    mutedSnap.forEach((child) => {
      muted.add(child.key);
    });
  }
  cache = { uid: user.userId, blocked, muted };
  return cache;
};

export const invalidateBlocks = () => {
  cache = null;
};

export const getBlockedUids = async () => (await load()).blocked;
export const getMutedUids = async () => (await load()).muted;
export const isBlocked = async (uid) => (await load()).blocked.has(uid);
export const isMuted = async (uid) => (await load()).muted.has(uid);

const ownUid = () => {
  const user = isLoggedIn();
  return user && user.userId;
};

export const blockUser = async (uid) => {
  const me = ownUid();
  if (!me || !uid || me === uid) return;
  await set(ref(db, `postit/blocks/${me}/${uid}`), true);
  invalidateBlocks();
};

export const unblockUser = async (uid) => {
  const me = ownUid();
  if (!me || !uid) return;
  await remove(ref(db, `postit/blocks/${me}/${uid}`));
  invalidateBlocks();
};

export const muteUser = async (uid) => {
  const me = ownUid();
  if (!me || !uid || me === uid) return;
  await set(ref(db, `postit/mutes/${me}/${uid}`), true);
  invalidateBlocks();
};

export const unmuteUser = async (uid) => {
  const me = ownUid();
  if (!me || !uid) return;
  await remove(ref(db, `postit/mutes/${me}/${uid}`));
  invalidateBlocks();
};
