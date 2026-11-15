import { Avatar } from "@mui/material";
import React, { useEffect, useState } from "react";
import { ref, get } from "firebase/database";
import { db } from "../firebase";
import { pseudoToKey, OFFICIAL_USERNAME } from "../helpers/authHelper";

const avatarCache = {};
const avatarListeners = new Set();

const notifyAvatarListeners = () => {
  avatarListeners.forEach((fn) => fn());
};

export const invalidateAvatarCache = (username) => {
  if (username) {
    delete avatarCache[username];
  } else {
    Object.keys(avatarCache).forEach((key) => delete avatarCache[key]);
  }
  notifyAvatarListeners();
};

// Instantly update the avatar everywhere it is displayed
export const setAvatarCache = (username, url) => {
  if (!username) return;
  avatarCache[username] = url || "";
  notifyAvatarListeners();
};

const resolveAvatarUrl = async (username) => {
  if (username in avatarCache) return avatarCache[username];

  try {
    const idSnap = await get(ref(db, "wouaffIds/" + pseudoToKey(username)));
    if (!idSnap.exists()) {
      avatarCache[username] = "";
      return "";
    }

    const uid = idSnap.val();
    const profileSnap = await get(ref(db, "profils/" + uid));
    const url =
      profileSnap.exists() && profileSnap.val().avatarUrl
        ? profileSnap.val().avatarUrl
        : "";

    avatarCache[username] = url;
    return url;
  } catch (err) {
    avatarCache[username] = "";
    return "";
  }
};

const UserAvatar = ({ username, height, width, component }) => {
  const [avatarUrl, setAvatarUrl] = useState(avatarCache[username] || "");

  useEffect(() => {
    let cancelled = false;

    const cached = avatarCache[username];
    if (cached !== undefined) {
      setAvatarUrl(cached);
      return;
    }

    resolveAvatarUrl(username).then((url) => {
      if (!cancelled) setAvatarUrl(url);
    });

    return () => {
      cancelled = true;
    };
  }, [username]);

  // React to avatar cache updates (e.g. profile avatar changed)
  useEffect(() => {
    let cancelled = false;

    const onAvatarChange = () => {
      resolveAvatarUrl(username).then((url) => {
        if (!cancelled) setAvatarUrl(url);
      });
    };

    avatarListeners.add(onAvatarChange);
    return () => {
      cancelled = true;
      avatarListeners.delete(onAvatarChange);
    };
  }, [username]);

  // The official Colibri account always displays the site logo
  const displayUrl =
    username === OFFICIAL_USERNAME ? "/logo.png" : avatarUrl || "";

  return (
    <Avatar
      component={component}
      alt={username ? `@${username}` : "User avatar"}
      imgProps={{ loading: "lazy", decoding: "async" }}
      sx={{
        height: height,
        width: width,
        backgroundColor: displayUrl ? "lightgray" : "primary.main",
        fontSize: width ? Math.min(width, height || width) / 2 : undefined,
      }}
      src={displayUrl || undefined}
    >
      {!displayUrl && username ? username.charAt(0).toUpperCase() : null}
    </Avatar>
  );
};

export default UserAvatar;
