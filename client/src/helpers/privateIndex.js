import { ref, get } from "firebase/database";
import { db } from "../firebase";

// Index of private accounts, maintained when privacy settings change.
// It lets screens show a padlock (and hide posts) without downloading
// every profile. Any component that needs it shares this one cache.
const TTL = 5 * 60 * 1000;
let cache = null;

export const getPrivateUids = async () => {
  if (cache && Date.now() - cache.time < TTL) {
    return cache.data;
  }
  try {
    const snap = await get(ref(db, "postit/privateUids"));
    const data = snap.exists() ? snap.val() : {};
    cache = { data, time: Date.now() };
    return data;
  } catch (err) {
    // Never block user lists or feeds because of the private index.
    console.log(err);
    return {};
  }
};

export const invalidatePrivateUids = () => {
  cache = null;
};
