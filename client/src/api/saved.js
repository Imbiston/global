import { ref, get, set, remove } from "firebase/database";
import { db } from "../firebase";
import { friendlyError } from "../helpers/errorMessages";
import { getPost } from "./posts";

const P = "postit";

export const isPostSaved = async (uid, postId) => {
  if (!uid || !postId) return false;
  try {
    const snap = await get(ref(db, `${P}/savedPosts/${uid}/${postId}`));
    return snap.exists();
  } catch (e) {
    return false;
  }
};

export const toggleSaved = async (uid, postId, saved) => {
  if (!uid || !postId) return { error: "Missing data" };
  try {
    const target = ref(db, `${P}/savedPosts/${uid}/${postId}`);
    if (saved) await set(target, { savedAt: Date.now() });
    else await remove(target);
    return { success: true };
  } catch (e) {
    console.log(e);
    return { error: friendlyError(e) };
  }
};

export const getSavedPosts = async (uid) => {
  if (!uid) return [];
  try {
    const snap = await get(ref(db, `${P}/savedPosts/${uid}`));
    const entries = [];
    snap.forEach((child) => {
      entries.push({ id: child.key, savedAt: (child.val() || {}).savedAt || 0 });
    });
    entries.sort((a, b) => b.savedAt - a.savedAt);
    const posts = await Promise.all(
      entries.map(async ({ id }) => {
        const post = await getPost(id);
        return post && post._id ? post : null;
      })
    );
    return posts.filter(Boolean);
  } catch (e) {
    console.log(e);
    return [];
  }
};
