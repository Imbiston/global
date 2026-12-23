import { ref, get, set } from "firebase/database";
import { db } from "../firebase";

const P = "postit";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;
export const INVITE_STORAGE_KEY = "Global:inviteCode";

const makeCode = () =>
  Array.from(
    { length: CODE_LENGTH },
    () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
  ).join("");

// A member's invite code never changes once created: it is stored in
// Firebase (byUid -> code, and code -> uid for later attribution).
export const getMyInviteCode = async (uid) => {
  if (!uid) return null;
  // Auth may not be restored yet on first render: retry briefly.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const mine = await get(ref(db, `${P}/inviteCodes/byUid/${uid}`));
      if (mine.exists()) return mine.val();

      for (let collision = 0; collision < 5; collision++) {
        const code = makeCode();
        const taken = await get(ref(db, `${P}/inviteCodes/codes/${code}`));
        if (taken.exists()) continue;
        try {
          await set(ref(db, `${P}/inviteCodes/byUid/${uid}`), code);
          await set(ref(db, `${P}/inviteCodes/codes/${code}`), uid);
        } catch (writeErr) {
          // Another tab/device may have created it, or rules denied: re-read.
          const mineAgain = await get(ref(db, `${P}/inviteCodes/byUid/${uid}`)).catch(() => null);
          if (mineAgain && mineAgain.exists()) return mineAgain.val();
          throw writeErr;
        }
        return code;
      }
      return null;
    } catch (err) {
      if (attempt === 2) {
        console.log("invite code failed", err);
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
  }
  return null;
};

export const inviteUrl = (code) =>
  code ? `${window.location.origin}/join/${code}` : window.location.origin;

export const rememberInvite = (code) => {
  try {
    localStorage.setItem(INVITE_STORAGE_KEY, code);
  } catch (e) {
    // Storage unavailable - attribution will just be skipped.
  }
};

export const getRememberedInvite = () => {
  try {
    return localStorage.getItem(INVITE_STORAGE_KEY);
  } catch (e) {
    return null;
  }
};

export const forgetInvite = () => {
  try {
    localStorage.removeItem(INVITE_STORAGE_KEY);
  } catch (e) {
    // Storage unavailable: nothing to clear.
  }
};
