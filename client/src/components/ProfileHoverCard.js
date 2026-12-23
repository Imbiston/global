import { Box, Popper, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ref, get } from "firebase/database";
import { db } from "../firebase";
import { fetchProfile, pseudoToKey } from "../helpers/authHelper";
import UserAvatar from "./UserAvatar";
import CertifiedBadge, { getTierForUid } from "./CertifiedBadge";
import FollowButton from "./FollowButton";
import { getFollowCounts } from "../api/follows";
import { useI18n } from "../helpers/i18n";
import { useResolvedImage } from "../hooks/useResolvedImage";
import {
  getModerationStatus,
  isHiddenAccount,
} from "../helpers/moderation";

// Twitter-style hover card: shown when the pointer rests on a username
// or @handle. Compact mini profile with banner, avatar, pseudo, badge,
// handle and a follow button.
const ProfileHoverCard = ({
  open,
  anchorEl,
  username,
  userId,
  onMouseEnter,
  onMouseLeave,
}) => {
  const { t } = useI18n();
  const [profile, setProfile] = useState(null);
  const [followCounts, setFollowCounts] = useState(null);
  const [avatarTier, setAvatarTier] = useState(null);
  const [resolvedUid, setResolvedUid] = useState(userId || null);
  const [hiddenAccount, setHiddenAccount] = useState(false);

  useEffect(() => {
    if (!open || !username) {
      setProfile(null);
      setAvatarTier(null);
      setFollowCounts(null);
      setResolvedUid(userId || null);
      return;
    }
    let cancelled = false;

    const load = async () => {
      let uid = userId;
      if (!uid) {
        try {
          const idSnap = await get(
            ref(db, "wouaffIds/" + pseudoToKey(username))
          );
          uid = idSnap.exists() ? idSnap.val() : null;
        } catch (err) {
          uid = null;
        }
      }
      if (!uid || cancelled) return;
      setResolvedUid(uid);
      const [p, tier, mod, counts] = await Promise.all([
        fetchProfile(uid),
        getTierForUid(uid),
        getModerationStatus(uid),
        getFollowCounts(uid).catch(() => null),
      ]);
      if (!cancelled) {
        setProfile(p);
        setAvatarTier(tier);
        setFollowCounts(counts);
        setHiddenAccount(isHiddenAccount(mod));
      }
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [open, username, userId]);

  const bannerUrl =
    !hiddenAccount &&
    profile &&
    typeof profile.bannerUrl === "string" &&
    /^https?:\/\//i.test(profile.bannerUrl)
      ? profile.bannerUrl
      : null;
  const resolvedBannerUrl = useResolvedImage(bannerUrl || "");
  const bannerColor =
    profile &&
    typeof profile.bannerColor === "string" &&
    /^#[0-9a-fA-F]{3,8}$/.test(profile.bannerColor)
      ? profile.bannerColor
      : null;

  return (
    <Popper
      open={open}
      anchorEl={anchorEl}
      placement="bottom-start"
      modifiers={[{ name: "offset", options: { offset: [0, 8] } }]}
      sx={{ zIndex: 1500 }}
    >
      <Box
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onClick={(e) => e.stopPropagation()}
        sx={{
          width: 272,
          // Same radius (16px) and border as the other floating panels
          // (menus, popovers, dialogs, cards).
          borderRadius: "16px",
          cornerShape: "squircle",
          border: "1px solid",
          borderColor: "divider",
          bgcolor: "background.paper",
          boxShadow: "0 10px 30px rgba(0, 0, 0, 0.18)",
          overflow: "hidden",
          cursor: "default",
        }}
      >
        <Box
          sx={{
            height: 58,
            bgcolor: bannerColor || "primary.main",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {resolvedBannerUrl && (
            <Box
              component="img"
              src={resolvedBannerUrl}
              alt=""
              sx={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          )}
        </Box>
        <Box sx={{ px: 1.5, pb: 1.25, mt: -2.5 }}>
          <Box
            component={Link}
            to={"/@" + username}
            className="avatar-link"
            onClick={(e) => e.stopPropagation()}
            sx={{
              display: "inline-flex",
              borderRadius: avatarTier === "business" ? "10px" : "50%",
              border: "2.5px solid",
              borderColor: "background.paper",
              lineHeight: 0,
              textDecoration: "none",
            }}
          >
            <UserAvatar width={46} height={46} username={username} />
          </Box>
          <Typography
            variant="subtitle1"
            component={Link}
            to={"/@" + username}
            onClick={(e) => e.stopPropagation()}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.25,
              minWidth: 0,
              fontWeight: 800,
              lineHeight: 1.2,
              color: "inherit",
              textDecoration: "none",
              "&:hover .hover-name": { textDecoration: "underline" },
              mt: 0.5,
            }}
          >
            <Box
              component="span"
              className="hover-name"
              sx={{
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {username}
            </Box>
            <CertifiedBadge
              uid={resolvedUid || userId}
              username={username}
            />
          </Typography>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              minWidth: 0,
            }}
          >
            <Typography
              variant="body2"
              color="text.secondary"
              noWrap
              sx={{ minWidth: 0 }}
            >
              @{username}
            </Typography>
            <FollowButton
              targetUid={resolvedUid}
              size="medium"
              allowUnfollow
            />
          </Box>

          {profile && profile.bio && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                mt: 0.75,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {profile.bio}
            </Typography>
          )}

          {followCounts && (
            <Stack direction="row" spacing={1.5} sx={{ mt: 0.75 }}>
              <Typography variant="caption" color="text.secondary">
                <b>{followCounts.followers || 0}</b> {t("profile.followers")}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                <b>{followCounts.following || 0}</b> {t("profile.following")}
              </Typography>
            </Stack>
          )}
        </Box>
      </Box>
    </Popper>
  );
};

export default ProfileHoverCard;
