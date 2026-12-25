import { ref, get } from "firebase/database";
import { db } from "../firebase";

// Moderation state is kept outside /profils so a member can never delete their
// own suspension flag. Only the three coarse flags needed to hide suspended /
// banned accounts are publicly readable; sanction reasons stay staff/self-only.
const cache = new Map();

export const getModerationStatus = async (uid) => {
  if (!uid) return {};
  if (cache.has(uid)) return cache.get(uid);
  try {
    const [suspended, banned, until] = await Promise.all([
      get(ref(db, `postit/moderation/${uid}/suspended`)),
      get(ref(db, `postit/moderation/${uid}/banned`)),
      get(ref(db, `postit/moderation/${uid}/until`)),
    ]);
    const value = {};
    if (suspended.exists()) value.suspended = suspended.val();
    if (banned.exists()) value.banned = banned.val();
    if (until.exists()) value.until = until.val();
    cache.set(uid, value);
    return value;
  } catch (e) {
    return {};
  }
};

export const setModerationCache = (uid, value) => {
  if (!uid) return;
  cache.set(uid, value || {});
};

export const invalidateModeration = (uid) => {
  if (uid) cache.delete(uid);
  else cache.clear();
};

export const isHiddenAccount = (status) =>
  !!status && (status.suspended === true || status.banned === true);
