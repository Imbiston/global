import { useTheme } from "@emotion/react";
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Snackbar,
  Alert,
  Stack,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Lock, PencilSimple as Edit, Prohibit, Flag, Link as LinkIcon, CopySimple, Gear, QrCode } from "@phosphor-icons/react";
import GlobalQrCode from "./GlobalQrCode";
import { isLoggedIn, isOfficialUsername } from "../helpers/authHelper";
import { useResolvedImage } from "../hooks/useResolvedImage";
import ImageLightbox from "./ImageLightbox";
import ReportDialog, { formatReportReason } from "./ReportDialog";
import { useI18n } from "../helpers/i18n";
import { blockUser, unblockUser } from "../helpers/blocks";
import { reportUser, hasReportedUser } from "../api/posts";
import FollowButton from "./FollowButton";
import { ProfileSkeleton } from "./SkeletonLoader";
import ProfileBanner from "./ProfileBanner";
import ProfileMeta from "./ProfileMeta";
import UserAvatar from "./UserAvatar";
import MsIcon from "./MsIcon";
import CertifiedBadge, {
  getBusinessAffiliation,
  getTierForUid,
} from "./CertifiedBadge";
import HorizontalStack from "./util/HorizontalStack";
import Markdown from "./Markdown";

const formatCount = (value) => {
  const n = Number(value) || 0;
  return n >= 1000
    ? new Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(n)
    : String(n);
};

const Profile = (props) => {
  const [user, setUser] = useState(null);
  const [avatarTier, setAvatarTier] = useState(null);
  const [businessAffiliation, setBusinessAffiliation] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [qrUrl, setQrUrl] = useState("");
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [reportedUser, setReportedUser] = useState(false);
  const [snack, setSnack] = useState("");
  const [avatarOpen, setAvatarOpen] = useState(false);
  // Same image as the avatar (official account shows the site logo).
  const avatarSource =
    user && isOfficialUsername(user.username)
      ? process.env.PUBLIC_URL + "/assets/images/global-avatar.png"
      : (user && user.avatarUrl) || "";
  const resolvedAvatar = useResolvedImage(avatarSource);
  const currentUser = isLoggedIn();
  const theme = useTheme();
  const { t } = useI18n();
  const iconColor = theme.palette.primary.main;
  const blockedByMe = !!props.blockedByMe;

  useEffect(() => {
    if (props.profile) {
      setUser(props.profile.user);
    }
  }, [props.profile]);

  // "verified" (Gold) accounts get square avatars — the ring must match
  useEffect(() => {
    if (!user || !user._id) {
      setAvatarTier(null);
      setBusinessAffiliation(null);
      return;
    }
    let cancelled = false;
    Promise.all([
      getTierForUid(user._id),
      getBusinessAffiliation(user._id),
    ]).then(([tier, affiliation]) => {
      if (!cancelled) {
        setAvatarTier(tier);
        setBusinessAffiliation(affiliation);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user && user._id]);

  const handleCopyLink = async () => {
    setMenuAnchor(null);
    if (!user) return;
    const url = `${window.location.origin}/@${user.username}`;
    try {
      await navigator.clipboard.writeText(url);
      setSnack(t("profile.linkCopied"));
    } catch (e) {
      setSnack(t("profile.linkCopyFailed"));
    }
  };

  // QR code of the profile URL, opened from the ⋮ menu (or the QR button
  // on your own profile).
  const handleShowQr = () => {
    setMenuAnchor(null);
    if (!user) return;
    setQrUrl(`${window.location.origin}/@${user.username}`);
    setQrOpen(true);
  };

  const handleReportUser = () => {
    setMenuAnchor(null);
    if (!currentUser || !user) return;
    setReportOpen(true);
  };

  const submitUserReport = async (reasonKey, details) => {
    if (!currentUser || !user || reportBusy) return;
    setReportBusy(true);
    const res = await reportUser(
      user,
      currentUser,
      formatReportReason(reasonKey, details)
    );
    setReportBusy(false);
    setReportOpen(false);
    if (res && (res.success || res.error === "already_reported")) {
      setReportedUser(true);
      setSnack(
        res.error === "already_reported"
          ? t("profile.alreadyReported")
          : t("profile.reportSent")
      );
    } else {
      setSnack(t("profile.reportError"));
    }
  };

  const handleBlockToggle = async () => {
    setMenuAnchor(null);
    if (!currentUser || !user || !user._id) return;
    if (blockedByMe) {
      await unblockUser(user._id);
      setSnack(t("profile.unblocked"));
      props.onBlockedChange && props.onBlockedChange(false);
    } else {
      await blockUser(user._id);
      setSnack(t("profile.blocked"));
      props.onBlockedChange && props.onBlockedChange(true);
    }
  };

  const handleOpenMenu = async (e) => {
    setMenuAnchor(e.currentTarget);
    if (currentUser && user && !reportedUser) {
      const already = await hasReportedUser(user._id, currentUser.userId);
      if (already) setReportedUser(true);
    }
  };

  return (
    <Card sx={{ overflow: "hidden", borderRadius: "0 0 16px 16px" }}>
      {user ? (
        <Stack spacing={0} sx={{ alignItems: "stretch" }}>
          <Box sx={{ position: "relative" }}>
            <ProfileBanner
              bannerUrl={props.hideMedia ? "" : user.bannerUrl}
              bannerColor={user.bannerColor}
            />
            {currentUser && user._id === currentUser.userId && (
              <IconButton
                component={RouterLink}
                to="/settings"
                aria-label={t("nav.settings")}
                sx={{
                  position: "absolute",
                  top: 8,
                  left: 8,
                  zIndex: 2,
                  color: "#fff",
                  bgcolor: "rgba(0,0,0,0.35)",
                  "&:hover": { bgcolor: "rgba(0,0,0,0.55)" },
                }}
              >
                <Gear size={20} />
              </IconButton>
            )}
          </Box>

          {/* Avatar overlapping the banner + action buttons on the right */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", sm: "flex-end" },
              flexWrap: "wrap",
              gap: 1,
              px: 2,
              mt: "-54px",
              position: "relative",
              zIndex: 1,
            }}
          >
            <Box
              onClick={() => {
                if (!props.hideMedia && resolvedAvatar) setAvatarOpen(true);
              }}
              sx={{
                borderRadius: avatarTier === "business" ? "12px" : "50%",
                border: "4px solid",
                borderColor: "background.paper",
                bgcolor: "background.paper",
                lineHeight: 0,
                cursor: resolvedAvatar ? "zoom-in" : "default",
              }}
            >
              <UserAvatar width={108} height={108} username={user.username} hidden={props.hideMedia} />
            </Box>

            {currentUser && user._id === currentUser.userId ? (
              <HorizontalStack
                spacing={0.5}
                sx={{
                  width: { xs: "100%", sm: "auto" },
                  mt: { xs: 1, sm: 0 },
                }}
              >
                <Button
                  variant="outlined"
                  startIcon={<Edit size={20} color={iconColor} />}
                  onClick={props.handleEditing}
                  sx={{
                    textTransform: "none",
                    fontWeight: 700,
                    borderRadius: 999,
                    px: 2.5,
                    py: 0.9,
                    fontSize: 15,
                  }}
                >
                  {t("profile.edit")}
                </Button>
                <IconButton
                  size="small"
                  onClick={handleShowQr}
                  aria-label={t("profile.qrCode")}
                  title={t("profile.qrCode")}
                >
                  <QrCode size={20} />
                </IconButton>
              </HorizontalStack>
            ) : currentUser ? (
              <HorizontalStack
                spacing={1}
                sx={{
                  width: { xs: "100%", sm: "auto" },
                  mt: { xs: 1, sm: 0 },
                }}
              >
                <IconButton
                  size="small"
                  onClick={handleOpenMenu}
                  aria-label={t("profile.optionsAria")}
                >
                  <MsIcon name="more_vert" size={22} />
                </IconButton>
                <Menu
                  anchorEl={menuAnchor}
                  open={Boolean(menuAnchor)}
                  onClose={() => setMenuAnchor(null)}
                >
                  <MenuItem onClick={handleCopyLink}>
                    <ListItemIcon><CopySimple size={18} /></ListItemIcon>
                    {t("profile.copyLink")}
                  </MenuItem>
                  <MenuItem onClick={handleShowQr}>
                    <ListItemIcon><QrCode size={18} /></ListItemIcon>
                    {t("profile.qrCode")}
                  </MenuItem>
                  <MenuItem onClick={handleReportUser} disabled={reportedUser}>
                    <ListItemIcon><Flag size={18} /></ListItemIcon>
                    {reportedUser ? t("profile.alreadyReported") : t("profile.reportUser")}
                  </MenuItem>
                  <MenuItem onClick={handleBlockToggle} sx={{ color: blockedByMe ? "text.primary" : "error.main" }}>
                    <ListItemIcon><Prohibit size={18} /></ListItemIcon>
                    {blockedByMe ? t("profile.unblock") : t("profile.block")}
                  </MenuItem>
                </Menu>

                {blockedByMe ? (
                  <Button
                    variant="contained"
                    size="small"
                    onClick={handleBlockToggle}
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    {t("profile.unblock")}
                  </Button>
                ) : (
                  <>
                    <FollowButton
                      targetUid={user._id}
                      size="medium"
                      allowUnfollow
                      onChange={props.onFollowChange}
                    />
                    {props.canMessage && (
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={props.handleMessage}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                      >
                        {t("profile.message")}
                      </Button>
                    )}
                  </>
                )}
              </HorizontalStack>
            ) : null}
          </Box>

          <Box sx={{ px: 2, pb: 2, pt: 1 }}>
            <HorizontalStack spacing={0.75} alignItems="center">
              <Typography
                variant="h6"
                sx={{
                  fontWeight: 800,
                  fontSize: { xs: 24, sm: 22 },
                  display: "inline-flex",
                  alignItems: "center",
                  minWidth: 0,
                }}
              >
                <Box
                  component="span"
                  sx={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {user.username}
                </Box>
                <CertifiedBadge
                  uid={user._id}
                  username={user.username}
                  affiliation={businessAffiliation}
                />
              </Typography>
            </HorizontalStack>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ lineHeight: 1.2, mt: "-2px" }}
            >
              @{(user.wouaffId || "").replace(/^@/, "") || user.username}
            </Typography>

            {props.restricted ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 1.5, display: "flex", alignItems: "center", gap: 0.5 }}
              >
                <Lock size={16} /> {t("profile.privateAccount")}
              </Typography>
            ) : (
              <>
                {user.biography ? (
                  <Box sx={{ mt: 1.5 }}>
                    <Markdown content={user.biography} />
                  </Box>
                ) : (
                  <Typography variant="body2" sx={{ mt: 1.5 }}>
                    <i>{t("profile.noBio")}</i>
                  </Typography>
                )}

                <ProfileMeta user={user} />

                <Stack direction="row" sx={{ mt: 2, width: "100%" }}>
                  {[
                    {
                      value: props.profile.followCounts
                        ? props.profile.followCounts.followers
                        : 0,
                      label: t("profile.followers"),
                    },
                    {
                      value: props.profile.followCounts
                        ? props.profile.followCounts.following
                        : 0,
                      label: t("profile.following"),
                    },
                    {
                      value: props.profile.posts.likeCount,
                      label: t("profile.likes"),
                    },
                    {
                      value: props.profile.posts.count,
                      label: t("profile.tab.posts"),
                    },
                  ].map((stat) => (
                    <Box
                      key={stat.label}
                      sx={{ flex: 1, textAlign: "left", minWidth: 0 }}
                    >
                      <Typography
                        sx={{
                          fontWeight: 800,
                          fontSize: 17,
                          lineHeight: 1.1,
                          color: "text.primary",
                        }}
                      >
                        {formatCount(stat.value)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {stat.label}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              </>
            )}
          </Box>
        </Stack>
      ) : (
        <ProfileSkeleton />
      )}
      <ImageLightbox
        open={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        urls={resolvedAvatar ? [resolvedAvatar] : []}
        startIndex={0}
      />

      <ReportDialog
        open={reportOpen}
        target={`@${(user && user.username) || "user"}`}
        onClose={() => setReportOpen(false)}
        onConfirm={submitUserReport}
        busy={reportBusy}
      />

      <Snackbar open={!!snack} autoHideDuration={2500} onClose={() => setSnack("")}>
        <Alert severity="info" variant="filled" onClose={() => setSnack("")} sx={{ width: "100%" }}>
          {snack}
        </Alert>
      </Snackbar>

      <Dialog
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          {t("profile.qrTitle")}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} alignItems="center">
            <GlobalQrCode value={qrUrl} alt={t("profile.qrTitle")} />
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ wordBreak: "break-all", textAlign: "center" }}
            >
              {qrUrl}
            </Typography>
            <Button
              size="small"
              onClick={() => {
                navigator.clipboard.writeText(qrUrl).then(
                  () => setSnack(t("profile.linkCopied")),
                  () => setSnack(t("profile.linkCopyFailed"))
                );
              }}
            >
              {t("profile.copyLink")}
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default Profile;
