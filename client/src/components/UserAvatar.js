import { Avatar } from "@mui/material";
import React, { useEffect, useState } from "react";
import { ref, get } from "firebase/database";
import { db } from "../firebase";
import { pseudoToKey, isOfficialUsername } from "../helpers/authHelper";
import { normalizePrivacy } from "../helpers/privacy";
import { getTierForUid } from "./CertifiedBadge";
import { useResolvedImage } from "../hooks/useResolvedImage";
import {
  getModerationStatus,
  isHiddenAccount,
} from "../helpers/moderation";

const avatarCache = {};
const tierCache = {};
const privacyCache = {}; // username -> normalized privacy settings
const visibilityCache = {}; // `${username}|${viewerUid}` -> boolean
const avatarListeners = new Set();

const notifyAvatarListeners = () => {
  avatarListeners.forEach((fn) => fn());
};

export const invalidateAvatarCache = (username) => {
  if (username) {
    delete avatarCache[username];
    delete privacyCache[username];
    Object.keys(visibilityCache)
      .filter((key) => key.startsWith(username + "|"))
      .forEach((key) => delete visibilityCache[key]);
  } else {
    Object.keys(avatarCache).forEach((key) => delete avatarCache[key]);
    Object.keys(privacyCache).forEach((key) => delete privacyCache[key]);
    Object.keys(visibilityCache).forEach((key) => delete visibilityCache[key]);
  }
  notifyAvatarListeners();
};

// Instantly update the avatar everywhere it is displayed
export const setAvatarCache = (username, url) => {
  if (!username) return;
  avatarCache[username] = url || "";
  notifyAvatarListeners();
};

// Visibility depends on the viewer's follow relationship: clear the cached
// decisions after a follow/unfollow so avatars lock or unlock immediately.
export const invalidateMediaVisibility = () => {
  Object.keys(visibilityCache).forEach((key) => delete visibilityCache[key]);
  notifyAvatarListeners();
};

// Avatars and banners are public for every account: always visible.
const isMediaVisible = async () => true;

const resolveAvatar = async (username) => {
  if (username in avatarCache && privacyCache[username]) {
    const allowed = await isMediaVisible(username);
    return {
      url: allowed ? avatarCache[username] : "",
      tier: tierCache[username] ?? null,
    };
  }

  try {
    const idSnap = await get(ref(db, "usernames/" + pseudoToKey(username)));
    if (!idSnap.exists()) {
      avatarCache[username] = "";
      tierCache[username] = null;
      privacyCache[username] = normalizePrivacy(null);
      return { url: "", tier: null };
    }

    const uid = idSnap.val();
    const [profileSnap, tier] = await Promise.all([
      get(ref(db, "profils/" + uid)),
      getTierForUid(uid),
    ]);
    const profile = profileSnap.exists() ? profileSnap.val() : null;
    privacyCache[username] = normalizePrivacy(profile && profile.privacy);

    // Suspended/banned accounts show no avatar (only pseudo and @).
    const hiddenAccount = isHiddenAccount(await getModerationStatus(uid));
    const url =
      !hiddenAccount && profile && profile.avatarUrl ? profile.avatarUrl : "";
    const allowed = await isMediaVisible(username, undefined, uid);

    avatarCache[username] = url;
    tierCache[username] = tier;
    return { url: allowed ? url : "", tier };
  } catch (err) {
    avatarCache[username] = "";
    tierCache[username] = null;
    privacyCache[username] = normalizePrivacy(null);
    return { url: "", tier: null };
  }
};

const UserAvatar = ({
  username,
  height,
  width,
  component,
  hidden = false,
  fit,
  transparent = false,
}) => {
  const [avatarUrl, setAvatarUrl] = useState(avatarCache[username] || "");
  const [tier, setTier] = useState(tierCache[username] ?? null);
  const [broken, setBroken] = useState(false);
  // /i/<id> URLs hold the image inside RTDB: resolve them for <img src>.
  const resolvedAvatarUrl = useResolvedImage(avatarUrl);

  // A dead avatar URL (404) must never stay broken: fall back to the default.
  useEffect(() => {
    setBroken(false);
  }, [resolvedAvatarUrl]);

  useEffect(() => {
    let cancelled = false;

    const cached = avatarCache[username];
    if (cached !== undefined && privacyCache[username]) {
      setTier(tierCache[username] ?? null);
      isMediaVisible(username).then((allowed) => {
        if (!cancelled) setAvatarUrl(allowed ? cached : "");
      });
      return () => {
        cancelled = true;
      };
    }

    resolveAvatar(username).then(({ url, tier }) => {
      if (!cancelled) {
        setAvatarUrl(url);
        setTier(tier);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [username]);

  // React to avatar cache updates (e.g. profile avatar changed)
  useEffect(() => {
    let cancelled = false;

    const onAvatarChange = () => {
      resolveAvatar(username).then(({ url, tier }) => {
        if (!cancelled) {
          setAvatarUrl(url);
          setTier(tier);
        }
      });
    };

    avatarListeners.add(onAvatarChange);
    return () => {
      cancelled = true;
      avatarListeners.delete(onAvatarChange);
    };
  }, [username]);

  // The official Global account always displays the site logo
  const official = isOfficialUsername(username);
  const displayUrl = official
    ? "/assets/images/global-avatar.png"
    : hidden
    ? ""
    : (resolvedAvatarUrl && !broken ? resolvedAvatarUrl : "") ||
      "/assets/images/default-avatar.png";

  const isDefaultAvatar = displayUrl === "/assets/images/default-avatar.png";
  return (
    <Avatar
      component={component}
      alt={username ? `@${username}` : "User avatar"}
      src={displayUrl || undefined}
      sx={{
        height: height,
        width: width,
        // Business accounts (gold badge) get a square avatar
        borderRadius: tier === "business" ? "8px" : undefined,
        backgroundColor:
          transparent || !official ? "transparent" : "background.default",
        fontSize:
          typeof width === "number"
            ? Math.min(width, typeof height === "number" ? height : width) / 2
            : undefined,
      }}
      imgProps={{
        loading: "lazy",
        decoding: "async",
        onError: () => setBroken(true),
        style:
          fit === "contain"
            ? {
                objectFit: "contain",
                objectPosition: "center",
                padding: "12%",
                boxSizing: "border-box",
              }
            : official || isDefaultAvatar
            ? { objectFit: official ? "contain" : "cover", objectPosition: "center" }
            : undefined,
      }}
    >
      {!displayUrl && username ? username.charAt(0).toUpperCase() : null}
    </Avatar>
  );
};

export default UserAvatar;
