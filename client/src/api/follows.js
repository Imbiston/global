import { ref, get, set, remove } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";
import { friendlyError } from "../helpers/errorMessages";

const P = "postit";

const followUser = async (targetUid) => {
  try {
    const user = isLoggedIn();
    if (!user || !targetUid || user.userId === targetUid) {
      return { error: "Cannot follow this user" };
    }

    const now = Date.now();
    await set(ref(db, `${P}/follows/${user.userId}/${targetUid}`), {
      createdAt: now,
    });
    await set(ref(db, `${P}/followers/${targetUid}/${user.userId}`), {
      createdAt: now,
    });

    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

const unfollowUser = async (targetUid) => {
  try {
    const user = isLoggedIn();
    if (!user || !targetUid) {
      return { error: "Cannot unfollow" };
    }

    await remove(ref(db, `${P}/follows/${user.userId}/${targetUid}`));
    await remove(ref(db, `${P}/followers/${targetUid}/${user.userId}`));

    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

const isFollowing = async (targetUid) => {
  try {
    const user = isLoggedIn();
    if (!user || !targetUid || user.userId === targetUid) return false;

    const snap = await get(
      ref(db, `${P}/follows/${user.userId}/${targetUid}`)
    );
    return snap.exists();
  } catch (err) {
    console.log(err);
    return false;
  }
};

// Both directions of the follow relation between two users, in one shot.
// Used by privacy checks (who can see my media / message me).
const getRelationship = async (viewerUid, targetUid) => {
  const empty = {
    isSelf: false,
    viewerFollows: false,
    targetFollows: false,
  };
  if (!viewerUid || !targetUid) return empty;
  if (viewerUid === targetUid) return { ...empty, isSelf: true };

  try {
    const [viewerSnap, targetSnap] = await Promise.all([
      get(ref(db, `${P}/follows/${viewerUid}/${targetUid}`)),
      get(ref(db, `${P}/follows/${targetUid}/${viewerUid}`)),
    ]);
    return {
      isSelf: false,
      viewerFollows: viewerSnap.exists(),
      targetFollows: targetSnap.exists(),
    };
  } catch (err) {
    console.log(err);
    return empty;
  }
};

const getFollowCounts = async (uid) => {
  try {
    const [followersSnap, followingSnap] = await Promise.all([
      get(ref(db, `${P}/followers/${uid}`)),
      get(ref(db, `${P}/follows/${uid}`)),
    ]);

    return {
      followers: followersSnap.exists() ? followersSnap.size : 0,
      following: followingSnap.exists() ? followingSnap.size : 0,
    };
  } catch (err) {
    console.log(err);
    return { followers: 0, following: 0 };
  }
};

export { followUser, unfollowUser, isFollowing, getRelationship, getFollowCounts };
