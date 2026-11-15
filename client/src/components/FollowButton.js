import { Button, Tooltip } from "@mui/material";
import React, { useEffect, useState } from "react";
import MsIcon from "./MsIcon";
import { followUser, unfollowUser, isFollowing } from "../api/follows";
import { isLoggedIn } from "../helpers/authHelper";

// allowUnfollow: only on the user's profile page — everywhere else the
// button disappears once the user is followed.
const FollowButton = ({ targetUid, size = "small", allowUnfollow = false }) => {
  const user = isLoggedIn();
  const [following, setFollowing] = useState(false);
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [justFollowed, setJustFollowed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!user || !targetUid || user.userId === targetUid) {
      setChecked(true);
      return;
    }

    isFollowing(targetUid).then((result) => {
      if (!cancelled) {
        setFollowing(result);
        setChecked(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [targetUid, user && user.userId]);

  if (!user || !targetUid || user.userId === targetUid || !checked) {
    return null;
  }

  if (following && !allowUnfollow && !justFollowed) {
    return null;
  }

  const handleClick = async (e) => {
    e.stopPropagation();
    if (loading) return;

    // Optimistic: flip the state instantly, confirm with Firebase in background
    const previous = following;
    setLoading(true);
    setFollowing(!previous);

    const result = previous
      ? await unfollowUser(targetUid)
      : await followUser(targetUid);

    setLoading(false);
    if (result && result.error) {
      setFollowing(previous);
    } else if (!previous && !allowUnfollow) {
      // Brief "Following" confirmation, then the button disappears
      setJustFollowed(true);
      setTimeout(() => setJustFollowed(false), 1050);
    }
  };

  if (size === "small") {
    if (justFollowed) {
      return (
        <span className="follow-confirm" style={{ display: "inline-flex" }}>
          <MsIcon name="check_circle" size={22} color="#2e7d32" />
        </span>
      );
    }
    return (
      <Tooltip title={following ? "Unfollow" : "Follow"} arrow>
        <span
          onClick={handleClick}
          style={{
            display: "inline-flex",
            cursor: loading ? "default" : "pointer",
            opacity: loading ? 0.5 : 1,
          }}
        >
          <MsIcon name={following ? "person" : "add"} size={22} />
        </span>
      </Tooltip>
    );
  }

  if (justFollowed) {
    return (
      <Button
        size={size}
        variant="outlined"
        color="success"
        disabled
        className="follow-confirm"
        sx={{ minWidth: 90, textTransform: "none" }}
        startIcon={<MsIcon name="check_circle" size={18} />}
      >
        Following
      </Button>
    );
  }

  return (
    <Button
      size={size}
      variant={following ? "text" : "contained"}
      color={following ? "inherit" : "primary"}
      disabled={loading}
      onClick={handleClick}
      sx={{ minWidth: 90, textTransform: "none" }}
    >
      {following ? "Following" : "Follow"}
    </Button>
  );
};

export default FollowButton;
