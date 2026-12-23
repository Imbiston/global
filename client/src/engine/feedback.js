// GRE - explicit user feedback, stored per user in the Realtime Database
// (postit/recommendationFeedback/{uid}/{postId}). It really influences the
// next recommendations (negative entries are filtered out of the feed).

import { get, ref, remove, set } from "firebase/database";
import { db } from "../firebase";

const P = "postit";

export const FEEDBACK_TYPES = {
  NOT_INTERESTED: "not_interested",
  LESS_LIKE_THIS: "less_like_this",
  MORE_LIKE_THIS: "more_like_this",
  MUTE_AUTHOR: "mute_author",
  HIDE_TOPIC: "hide_topic",
};

// Types that hide the post from the recommendations.
export const NEGATIVE_FEEDBACK = [
  FEEDBACK_TYPES.NOT_INTERESTED,
  FEEDBACK_TYPES.LESS_LIKE_THIS,
  FEEDBACK_TYPES.MUTE_AUTHOR,
  FEEDBACK_TYPES.HIDE_TOPIC,
];

export const setRecommendationFeedback = async (
  uid,
  postId,
  type,
  extra = {}
) => {
  if (!uid || !postId || !type) return false;
  try {
    await set(ref(db, `${P}/recommendationFeedback/${uid}/${postId}`), {
      type,
      at: Date.now(),
      ...extra,
    });
    return true;
  } catch (e) {
    return false;
  }
};

export const getRecommendationFeedback = async (uid) => {
  if (!uid) return {};
  try {
    const snap = await get(ref(db, `${P}/recommendationFeedback/${uid}`));
    return snap.exists() ? snap.val() || {} : {};
  } catch (e) {
    return {};
  }
};

export const clearRecommendationFeedback = async (uid, postId) => {
  if (!uid || !postId) return false;
  try {
    await remove(ref(db, `${P}/recommendationFeedback/${uid}/${postId}`));
    return true;
  } catch (e) {
    return false;
  }
};

// Post ids the user does not want to see anymore.
export const hiddenPostIds = (feedback) =>
  Object.entries(feedback || {})
    .filter(([, value]) => NEGATIVE_FEEDBACK.includes(value && value.type))
    .map(([postId]) => postId);
