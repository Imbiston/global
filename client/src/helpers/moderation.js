import { ref, get } from "firebase/database";
import { db } from "../firebase";

// Staff-only moderation state, kept outside /profils so a member can never
// delete their own suspension flag. Readable for display (the UI hides the
// content), the database rules are the real enforcement.
const cache = new Map();

export const getModerationStatus = async (uid) => {
  if (!uid) return {};
  if (cache.has(uid)) return cache.get(uid);
  try {
    const snap = await get(ref(db, `postit/moderation/${uid}`));
    const value = snap.exists() ? snap.val() || {} : {};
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
