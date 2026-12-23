import { Badge, Box, Button, Dialog, DialogContent, IconButton, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack, Tooltip, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn, logoutUser, isStaff } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import MsIcon from "./MsIcon";
import CertifiedBadge from "./CertifiedBadge";
import PostComposer from "./PostComposer";
import UserAvatar from "./UserAvatar";
import Logo from "./Logo";
import {
  PencilSimple,
  UserPlus,
  Plus,
  SignIn,
  DiscordLogo,
  ShieldWarning,
  House,
  MagnifyingGlass,
  PaperPlaneTilt,
  Users,
  SealCheck,
  Bell,
} from "@phosphor-icons/react";
import { getMyInviteCode, inviteUrl } from "../api/invites";

const DISCORD_URL = "https://discord.gg/mCuDpgwHXS";

// Same Phosphor icon in outline (regular) and solid (fill) weights.
const NAV_ICONS = {
  home: House,
  search: MagnifyingGlass,
  send: PaperPlaneTilt,
  group: Users,
  verified: SealCheck,
  notifications: Bell,
};


// Twitter-style left navigation: icon + label rows, docked to the left
// edge on large screens. The top Navbar covers mobile/smaller desktops.
// `compact` keeps only the icons (used on the messenger page to give the
// conversations more room).
const LeftNav = ({ compact = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const user = isLoggedIn();
  const username = user && user.username;
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuPos, setMenuPos] = useState(null);
  const [isStaffUser, setIsStaffUser] = useState(false);
  const closeMenu = () => {
    setMenuAnchor(null);
    setMenuPos(null);
  };
  const openMenuAtEvent = (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
    setMenuPos({ top: e.clientY, left: e.clientX });
  };
  const [postDialogOpen, setPostDialogOpen] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inviteCode, setInviteCode] = useState(null);

  useEffect(() => {
    if (!user || !user.userId) {
      setUnreadCount(0);
      setIsStaffUser(false);
      return;
    }
    const hiddenIdsRef = { current: new Set() };
    const unsubHidden = onValue(
      ref(db, `postit/hiddenChats/${user.userId}`),
      (snap) => {
        const ids = new Set();
        snap.forEach((child) => {
          ids.add(child.key);
        });
        hiddenIdsRef.current = ids;
      }
    );
    const unsubscribe = onValue(
      ref(db, `postit/userChats/${user.userId}`),
      (snap) => {
        let total = 0;
        snap.forEach((child) => {
          if (!hiddenIdsRef.current.has(child.key)) {
            total += child.val().unread || 0;
          }
        });
        setUnreadCount(total);
      }
    );
    isStaff(user.userId).then((v) => setIsStaffUser(!!v)).catch(() => setIsStaffUser(false));
    return () => {
      unsubscribe();
      unsubHidden();
    };
  }, [user && user.userId]);

  // Stable per-user invite code (created once, never changes).
  useEffect(() => {
    if (!user || !user.userId) return;
    let cancelled = false;
    getMyInviteCode(user.userId).then((code) => {
      if (!cancelled) setInviteCode(code);
    });
    return () => {
      cancelled = true;
    };
  }, [user && user.userId]);

  // Unread notifications badge
  useEffect(() => {
    if (!user || !user.userId) {
      setUnreadNotifs(0);
      return;
    }
    const unsub = onValue(
      ref(db, `postit/notifications/${user.userId}`),
      (snap) => {
        let total = 0;
        snap.forEach((child) => {
          if ((child.val() || {}).read !== true) total += 1;
        });
        setUnreadNotifs(total);
      }
    );
    return () => unsub();
  }, [user && user.userId]);

  const isActive = (to) =>
    location.pathname === to || location.pathname.startsWith(to + "/");
  const itemSx = (active) => ({
    borderRadius: 999,
    py: 1.1,
    px: 2,
    minHeight: 0,
    alignItems: "center",
    color: active ? "text.primary" : "text.secondary",
    // Keep hover/selected/ripple/focus effects clipped to the same shape
    // as the button so the click ripple covers the whole item.
    overflow: "hidden",
    "&:hover": { bgcolor: "action.hover" },
    // Selected: no grey background, only blue text (set via `color` above).
    "&.Mui-selected": { bgcolor: "transparent" },
    "&.Mui-selected:hover": { bgcolor: "action.hover" },
    "& .MuiTouchRipple-root": {
      borderRadius: "inherit",
      cornerShape: "inherit",
      inset: 0,
      overflow: "hidden",
    },
    "&.Mui-focusVisible": {
      // Inset shadow follows the button's radius exactly (outline could
      // differ from the pill shape).
      outline: "none",
      boxShadow: "inset 0 0 0 2px rgba(25,118,210,0.7)",
    },
  });

  const navItem = (to, icon, label, badge) => {
    const active = isActive(to);
    const button = (
      <ListItemButton
        component={Link}
        to={to}
        disableGutters
        selected={active}
        sx={{
          ...itemSx(active),
          ...(compact && {
            justifyContent: "center",
            mx: "auto",
            px: 0,
            py: 0,
            width: 48,
            height: 48,
            minWidth: 48,
            borderRadius: "50%",
          }),
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: compact ? 0 : 52,
            justifyContent: "center",
            color: "inherit",
          }}
        >
          {(() => {
            const NavIcon = NAV_ICONS[icon];
            const iconElement = NavIcon ? (
              <NavIcon size={28} weight={active ? "fill" : "regular"} />
            ) : (
              <MsIcon name={icon} size={28} fill={active} />
            );
            return badge ? (
              <Badge badgeContent={badge} color="error">
                {iconElement}
              </Badge>
            ) : (
              iconElement
            );
          })()}
        </ListItemIcon>
        {!compact && (
          <ListItemText
            primary={label}
            primaryTypographyProps={{
              fontSize: 20.5,
              fontWeight: active ? 700 : 500,
              lineHeight: 1.15,
            }}
          />
        )}
      </ListItemButton>
    );

    return compact ? (
      <Tooltip key={to} title={label} placement="right" arrow>
        {button}
      </Tooltip>
    ) : (
      <React.Fragment key={to}>{button}</React.Fragment>
    );
  };

  const accountMenu = (
    <Menu
      anchorEl={menuAnchor}
      anchorReference={menuPos ? "anchorPosition" : "anchorEl"}
      anchorPosition={menuPos || undefined}
      open={Boolean(menuAnchor) || Boolean(menuPos)}
      onClose={closeMenu}
      anchorOrigin={{ vertical: "top", horizontal: "right" }}
      transformOrigin={{ vertical: "bottom", horizontal: "right" }}
    >
      <MenuItem
        onClick={() => {
          closeMenu();
          navigate("/@" + username);
        }}
      >
        <ListItemIcon>
          <MsIcon name="person" size={20} />
        </ListItemIcon>
        {t("nav.profile")}
      </MenuItem>
      <MenuItem
        onClick={() => {
          closeMenu();
          navigate("/saved");
        }}
      >
        <ListItemIcon>
          <MsIcon name="bookmark" size={20} />
        </ListItemIcon>
        {t("nav.saved")}
      </MenuItem>
      <MenuItem
        onClick={() => {
          closeMenu();
          navigate("/settings");
        }}
      >
        <ListItemIcon>
          <MsIcon name="settings" size={20} />
        </ListItemIcon>
        {t("nav.settings")}
      </MenuItem>
      {(isStaffUser || (user && user.isAdmin)) && (
        <MenuItem
          onClick={() => {
            closeMenu();
            navigate("/moderation");
          }}
        >
          <ListItemIcon>
            <ShieldWarning size={20} />
          </ListItemIcon>
          {t("nav.moderation")}
        </MenuItem>
      )}
      <MenuItem
        onClick={() => {
          closeMenu();
          window.open(DISCORD_URL, "_blank", "noopener,noreferrer");
        }}
      >
        <ListItemIcon>
          <DiscordLogo size={20} />
        </ListItemIcon>
        Discord
      </MenuItem>
      <MenuItem
        onClick={async () => {
          const url = inviteUrl(inviteCode);
          try {
            if (navigator.share) {
              await navigator.share({ title: "Global", url });
              return;
            }
            await navigator.clipboard.writeText(url);
            setInviteCopied(true);
            setTimeout(() => setInviteCopied(false), 1800);
          } catch (e) {
            // Share cancelled
          }
        }}
      >
        <ListItemIcon>
          <UserPlus size={20} />
        </ListItemIcon>
        {inviteCopied ? t("nav.linkCopied") : t("nav.inviteFriends")}
      </MenuItem>
      <MenuItem
        onClick={() => {
          closeMenu();
          logoutUser();
          navigate("/");
        }}
        sx={{ color: "error.main" }}
      >
        <ListItemIcon sx={{ color: "error.main" }}>
          <MsIcon name="logout" size={20} />
        </ListItemIcon>
        {t("nav.logout")}
      </MenuItem>
    </Menu>
  );

  return (
    <Stack
      className="left-nav"
      sx={{
        pt: 2,
        pb: 1,
        pl: compact ? 0.5 : 5,
        pr: compact ? 0.5 : 0.5,
        width: "100%",
        minHeight: "100%",
      }}
    >
      {/* Brand */}
      <Stack
        direction="row"
        alignItems="center"
        onClick={() => navigate("/")}
        sx={{
          px: compact ? 0 : 2,
          py: 0.5,
          mb: 1,
          cursor: "pointer",
          justifyContent: compact ? "center" : "flex-start",
        }}
        aria-label={t("nav.home")}
      >
        <Box
          sx={{
            minWidth: compact ? 0 : 52,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <Logo height={compact ? 26 : 38} showText={false} />
        </Box>
        {!compact && (
          <Typography
            sx={{
              fontFamily: '"Hammersmith One", sans-serif',
              fontWeight: 800,
              fontSize: 22,
              color: "primary.main",
              lineHeight: 1,
            }}
          >
            Global
          </Typography>
        )}
      </Stack>

      {/* Main navigation */}
      <Stack
        spacing={compact ? 0.75 : 0.5}
        sx={
          compact
            ? {
                alignItems: "center",
                "& > *": { animation: "nav-item-in 0.25s ease both" },
              }
            : undefined
        }
      >
        {/* Sorted from the most useful to the least useful. */}
        {navItem("/", "home", t("nav.home"))}
        {user && navItem("/messages", "send", t("nav.messages"), unreadCount)}
        {user && navItem("/notifications", "notifications", t("nav.notifications"), unreadNotifs)}
        {navItem("/search", "search", t("nav.search"))}
        {user && navItem("/following", "group", t("nav.following"))}
        {user && navItem("/saved", "bookmark", t("nav.saved"))}
        {navItem("/colibri-plus", "verified", t("nav.plus"))}
        {user && navItem("/settings", "settings", t("nav.settings") || "Settings")}
      </Stack>

      {/* Bottom-pinned: Post CTA then the profile card */}
      <Stack
        spacing={0.75}
        sx={{
          mt: "auto",
          pt: 1.5,
          alignItems: compact ? "center" : "stretch",
        }}
      >
        {user &&
          (compact ? (
            <Tooltip title={t("common.newPost")} placement="right" arrow>
              <IconButton
                onClick={() => setPostDialogOpen(true)}
                aria-label={t("common.newPost")}
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  "&:hover": { bgcolor: "primary.dark" },
                }}
              >
                <Plus size={24} weight="bold" />
              </IconButton>
            </Tooltip>
          ) : (
            <Button
              variant="contained"
              startIcon={<PencilSimple size={22} weight="bold" />}
              onClick={() => setPostDialogOpen(true)}
              sx={{
                borderRadius: 999,
                py: 1.2,
                px: 10,
                mb: 1,
                width: "fit-content",
                alignSelf: "center",
                fontSize: 15,
                minWidth: 0,
                textTransform: "none",
                fontWeight: 700,
              }}
            >
              {t("common.post")}
            </Button>
          ))}

        {user ? (
          compact ? (
            <Stack spacing={0.25} alignItems="center" onContextMenu={openMenuAtEvent}>
              <Tooltip title={username} placement="right" arrow>
                <IconButton
                  component={Link}
                  to={"/@" + username}
                  sx={{
                    p: 0.5,
                    width: 44,
                    height: 44,
                    borderRadius: "50%",
                  }}
                  aria-label={t("common.yourProfile")}
                  onContextMenu={openMenuAtEvent}
                >
                  <UserAvatar width={40} height={40} username={username} />
                </IconButton>
              </Tooltip>
              <IconButton
                size="small"
                onClick={(e) => { setMenuPos(null); setMenuAnchor(e.currentTarget); }}
                onContextMenu={openMenuAtEvent}
                aria-label={t("common.accountOptions")}
                sx={{ color: "text.secondary", p: 0.75, ml: -0.5 }}
              >
                <MsIcon name="more_vert" size={20} />
              </IconButton>
              {accountMenu}
            </Stack>
          ) : (
            <Stack direction="row" alignItems="center" spacing={0} onContextMenu={openMenuAtEvent}>
              <ListItemButton
                component={Link}
                to={"/@" + username}
                selected={isActive("/@" + username)}
                onContextMenu={openMenuAtEvent}
                sx={{
                  ...itemSx(isActive("/@" + username)),
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <ListItemIcon sx={{ minWidth: 52 }}>
                  <UserAvatar width={40} height={40} username={username} />
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Stack spacing={0} sx={{ minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontWeight: 600,
                          fontSize: 16.5,
                          lineHeight: 1.2,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {username}
                        <CertifiedBadge
                          uid={user.userId}
                          username={username}
                        />
                      </Typography>
                      <Typography
                        color="text.secondary"
                        sx={{
                          fontSize: 13.5,
                          lineHeight: 1.15,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        @{username}
                      </Typography>
                    </Stack>
                  }
                />
              </ListItemButton>
              <IconButton
                size="small"
                onClick={(e) => { setMenuPos(null); setMenuAnchor(e.currentTarget); }}
                onContextMenu={openMenuAtEvent}
                aria-label={t("common.accountOptions")}
                sx={{ color: "text.secondary", p: 0.75, ml: -0.5 }}
              >
                <MsIcon name="more_vert" size={20} />
              </IconButton>
              {accountMenu}
            </Stack>
          )
        ) : compact ? (
          <Tooltip title={t("auth.login")} placement="right" arrow>
            <IconButton
              component={Link}
              to="/login"
              aria-label={t("auth.login")}
              sx={{
                bgcolor: "primary.main",
                color: "primary.contrastText",
                "&:hover": { bgcolor: "primary.dark" },
              }}
            >
              <SignIn size={24} />
            </IconButton>
          </Tooltip>
        ) : (
          <Button
            variant="contained"
            fullWidth
            component={Link}
            to="/login"
            sx={{
              borderRadius: 999,
              py: 0.9,
              fontSize: 14,
              minWidth: 0,
              textTransform: "none",
              fontWeight: 700,
            }}
          >
            {t("auth.login")}
          </Button>
        )}
      </Stack>

      <Dialog
        open={postDialogOpen}
        onClose={() => setPostDialogOpen(false)}
        fullWidth
        maxWidth="md"
        PaperProps={{
          sx: {
            alignSelf: "flex-start",
            mt: { xs: 3, sm: 6 },
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
            cornerShape: "squircle",
          },
        }}
      >
        <DialogContent sx={{ p: { xs: 1, sm: 1.5 }, pt: 0.5 }}>
          <PostComposer
            autoFocus
            large
            onCreated={() => setPostDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </Stack>
  );
};

export default LeftNav;
