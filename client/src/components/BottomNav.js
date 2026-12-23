import React, { useEffect, useState } from "react";
import { Badge, Box, IconButton } from "@mui/material";
import { Link, useLocation } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import MsIcon from "./MsIcon";
import UserAvatar from "./UserAvatar";
import {
  House,
  MagnifyingGlass,
  PaperPlaneTilt,
  Bell,
} from "@phosphor-icons/react";

// Icon wrapper: the active one gets the Global blue halo and a small pop
// animation when the page changes.
const NavIcon = ({ active, children }) => (
  <Box
    component="span"
    className={active ? "bottom-nav-active" : undefined}
    sx={{
      display: "inline-flex",
      filter: active
        ? "drop-shadow(0 0 5px rgba(25,118,210,0.55))"
        : "none",
      transition: "filter 0.2s ease",
    }}
  >
    {children}
  </Box>
);

// Global mobile navigation: one single component for every page.
const BottomNav = () => {
  const { t } = useI18n();
  const location = useLocation();
  const user = isLoggedIn();
  const username = user && user.username;
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  useEffect(() => {
    if (!user || !user.userId) {
      setUnreadCount(0);
      setUnreadNotifs(0);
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
    const unsubChats = onValue(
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
    const unsubNotifs = onValue(
      ref(db, `postit/notifications/${user.userId}`),
      (snap) => {
        let total = 0;
        snap.forEach((child) => {
          if ((child.val() || {}).read !== true) total += 1;
        });
        setUnreadNotifs(total);
      }
    );
    return () => {
      unsubChats();
      unsubHidden();
      unsubNotifs();
    };
  }, [user && user.userId]);

  // Exactly one entry can be active: "/" only matches the home page, and
  // sections match their own sub-routes (a conversation is still Messages).
  const isActive = (to) => {
    if (to === "/") return location.pathname === "/";
    return location.pathname === to || location.pathname.startsWith(to + "/");
  };

  const itemSx = (active) => ({
    flex: 1,
    height: 46,
    borderRadius: 0,
    color: active ? "primary.main" : "text.secondary",
    transition: "color 0.2s ease",
    // No circular background, no card: only the icon.
    "&:hover": {
      bgcolor: "transparent",
      color: active ? "primary.main" : "text.primary",
    },
    "&.Mui-focusVisible": { bgcolor: "transparent", outline: "none" },
    "&:active svg": { transform: "scale(0.85)" },
    "& svg": { transition: "transform 0.12s ease" },
  });

  const entries = [
    {
      to: "/",
      label: t("nav.home"),
      icon: (active) => (
        <House size={24} weight={active ? "fill" : "regular"} />
      ),
    },
    {
      to: "/search",
      label: t("nav.search"),
      icon: (active) => (
        <MagnifyingGlass size={24} weight={active ? "bold" : "regular"} />
      ),
    },
    user && {
      to: "/messages",
      label: t("nav.messages"),
      badge: unreadCount,
      icon: (active) => (
        <PaperPlaneTilt size={24} weight={active ? "fill" : "regular"} />
      ),
    },
    user && {
      to: "/notifications",
      label: t("nav.notifications"),
      badge: unreadNotifs,
      icon: (active) => (
        <Bell size={24} weight={active ? "fill" : "regular"} />
      ),
    },
    user
      ? {
          to: "/@" + username,
          label: t("nav.profile"),
          avatar: true,
        }
      : {
          to: "/login",
          label: t("auth.login"),
          icon: () => <MsIcon name="login" size={24} />,
        },
  ].filter(Boolean);

  return (
    <Box
      component="nav"
      sx={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1200,
        display: { xs: "flex", lg: "none" },
        alignItems: "center",
        justifyContent: "space-around",
        px: 0.5,
        pt: 0.5,
        bgcolor: "background.paper",
        borderTop: "1px solid",
        borderColor: "divider",
        // iOS / Android safe area.
        pb: "calc(env(safe-area-inset-bottom, 0px) + 4px)",
      }}
    >
      {entries.map((entry) => {
        const active = isActive(entry.to);
        return (
          <IconButton
            key={entry.to}
            component={Link}
            to={entry.to}
            disableRipple
            aria-label={entry.label}
            aria-current={active ? "page" : undefined}
            sx={itemSx(active)}
          >
            {entry.avatar ? (
              <Box
                sx={{
                  display: "inline-flex",
                  borderRadius: "50%",
                  outline: active ? "2px solid" : "none",
                  outlineColor: "primary.main",
                  outlineOffset: 1,
                }}
              >
                <UserAvatar width={26} height={26} username={username} />
              </Box>
            ) : entry.badge ? (
              <Badge badgeContent={entry.badge} color="error" max={99}>
                <NavIcon active={active}>{entry.icon(active)}</NavIcon>
              </Badge>
            ) : (
              <NavIcon active={active}>{entry.icon(active)}</NavIcon>
            )}
          </IconButton>
        );
      })}
    </Box>
  );
};

export default BottomNav;
