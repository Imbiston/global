import { get, push, ref, remove, set } from "firebase/database";
import { db } from "../firebase";
import { friendlyError } from "../helpers/errorMessages";

const MAX_KEEP_DAYS = 90;
const MAX_KEEP_MS = MAX_KEEP_DAYS * 24 * 60 * 60 * 1000;

const getUa = () => {
  try {
    return String(navigator.userAgent || "").slice(0, 200);
  } catch (e) {
    return "";
  }
};

export const logSecurityEvent = async (uid, type) => {
  if (!uid || !type) return;
  try {
    const now = Date.now();
    await push(ref(db, `postit/securityLog/${uid}`), {
      type: String(type).slice(0, 40),
      at: now,
      ua: getUa(),
    });
  } catch (e) {
    // best effort: never block auth flows
    console.log("security log failed", e);
  }
};

export const getSecurityLog = async (uid, limit = 50) => {
  if (!uid) return [];
  try {
    const snap = await get(ref(db, `postit/securityLog/${uid}`));
    if (!snap.exists()) return [];
    const rows = [];
    snap.forEach((child) => {
      rows.push({ id: child.key, ...(child.val() || {}) });
    });
    rows.sort((a, b) => (b.at || 0) - (a.at || 0));
    return rows.slice(0, limit);
  } catch (e) {
    console.log("security log read failed", e);
    return [];
  }
};

export const clearSecurityLog = async (uid) => {
  if (!uid) return { error: "Missing uid" };
  try {
    await remove(ref(db, `postit/securityLog/${uid}`));
    return { success: true };
  } catch (e) {
    return { error: friendlyError(e) };
  }
};

export const pruneSecurityLog = async (uid) => {
  if (!uid) return;
  try {
    const snap = await get(ref(db, `postit/securityLog/${uid}`));
    if (!snap.exists()) return;
    const cutoff = Date.now() - MAX_KEEP_MS;
    const removals = [];
    snap.forEach((child) => {
      const v = child.val() || {};
      if ((v.at || 0) < cutoff) {
        removals.push(remove(ref(db, `postit/securityLog/${uid}/${child.key}`)));
      }
    });
    if (removals.length) await Promise.allSettled(removals);
  } catch (e) {
    // ignore
  }
};
