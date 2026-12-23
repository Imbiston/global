import { ref, push, set, update, get } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";

const P = "postit";

const ACTION_TEXT = {
  like: "liked your post",
  comment: "commented on your post",
  reply: "replied to your comment",
  follow: "started following you",
  repost: "reposted your post",
};

// Short plain-text preview of a post/comment, safe for a notification body.
const excerpt = (value, max = 90) => {
  const text = String(value || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
};

// Creates a notification for another member. Never notifies yourself.
export const notifyUser = async (recipientUid, data) => {
  const actor = isLoggedIn();
  if (!recipientUid || !actor || !actor.userId) return;
  if (actor.userId === recipientUid) return;

  const actorName = actor.username ? "@" + actor.username : "Someone";
  const action = ACTION_TEXT[data.type] || "sent you a notification";
  const detail = excerpt(data.excerpt);
  const text =
    (data.text && String(data.text).trim()) ||
    `${actorName} ${action}${detail ? ": " + detail : ""}`;

  try {
    const notifRef = push(ref(db, `${P}/notifications/${recipientUid}`));
    await set(notifRef, {
      type: data.type,
      actorUid: actor.userId,
      actorPseudo: actor.username || null,
      postId: data.postId || null,
      commentId: data.commentId || null,
      url: data.url || null,
      text: text.slice(0, 240),
      createdAt: Date.now(),
      read: false,
    });
  } catch (e) {
    console.log("notify failed", e);
  }
};

// Marks a single notification as read (clicked by its owner).
export const markNotificationRead = async (uid, notifId) => {
  if (!uid || !notifId) return false;
  try {
    const path = `${P}/notifications/${uid}/${notifId}`;
    const snap = await get(ref(db, path));
    if (!snap.exists()) return false;
    const value = snap.val() || {};
    if (value.read === true) return true;
    // Try the minimal write first (works if parent validate accepts the
    // merged result). Fall back to rewriting the whole node.
    try {
      await update(ref(db), { [`${path}/read`]: true });
      return true;
    } catch (e) {
      await set(ref(db, path), { ...value, read: true });
      return true;
    }
  } catch (e) {
    console.log("mark notification read failed", e);
    return false;
  }
};

export const markAllNotificationsRead = async (uid) => {
  if (!uid) return false;
  try {
    const snap = await get(ref(db, `${P}/notifications/${uid}`));
    if (!snap.exists()) return true;

    const updates = {};
    snap.forEach((child) => {
      const value = child.val() || {};
      if (value.read !== true) {
        updates[`${P}/notifications/${uid}/${child.key}/read`] = true;
      }
    });
    if (Object.keys(updates).length) {
      try {
        await update(ref(db), updates);
      } catch (e) {
        // Fallback: some older/bad nodes may fail validate on partial merge
        // in practice; rewrite each failing node fully.
        for (const child of snap.forEach ? [] : []) {
          /* noop */
        }
        const entries = [];
        snap.forEach((child) => {
          if ((child.val() || {}).read !== true) {
            entries.push({ key: child.key, value: child.val() || {} });
          }
        });
        for (const entry of entries) {
          try {
            await set(ref(db, `${P}/notifications/${uid}/${entry.key}`), {
              ...entry.value,
              read: true,
            });
          } catch (err) {
            console.log("mark single notification read failed", err);
          }
        }
      }
    }
    return true;
  } catch (e) {
    console.log("mark notifications read failed", e);
    return false;
  }
};
