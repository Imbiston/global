import { useTheme } from "@emotion/react";
import {
  Avatar,
  Badge,
  IconButton,
  Stack,
  TextField,
  Button,
  InputAdornment,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useRef, useState } from "react";
import MsIcon from "./MsIcon";
import { Link, useNavigate } from "react-router-dom";
import { isLoggedIn, logoutUser } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import Logo from "./Logo";
import { MagnifyingGlass } from "@phosphor-icons/react";
import UserAvatar from "./UserAvatar";
import HorizontalStack from "./util/HorizontalStack";

const Navbar = ({ hideOnLg = false }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const user = isLoggedIn();
  const theme = useTheme();
  const username = user && isLoggedIn().username;
  const [search, setSearch] = useState("");
  const [searchIcon, setSearchIcon] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [width, setWindowWidth] = useState(0);
  const unreadInitRef = useRef(false);
  const prevUnreadRef = useRef(0);
  const hiddenChatIdsRef = useRef(new Set());

  useEffect(() => {
    updateDimensions();

    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  // Ask for notification permission once, as soon as the user is logged in
  useEffect(() => {
    if (!user || typeof Notification === "undefined") return;
    if (Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, [user && user.userId]);

  useEffect(() => {
    if (!user || !user.userId) {
      setUnreadCount(0);
      unreadInitRef.current = false;
      prevUnreadRef.current = 0;
      return;
    }

    // Hidden (closed) conversations don't count toward the badge/notifications
    const unsubHidden = onValue(
      ref(db, `postit/hiddenChats/${user.userId}`),
      (snap) => {
        const ids = new Set();
        snap.forEach((child) => {
          ids.add(child.key);
        });
        hiddenChatIdsRef.current = ids;
      }
    );

    const unsubscribe = onValue(
      ref(db, `postit/userChats/${user.userId}`),
      (snap) => {
        let total = 0;
        snap.forEach((child) => {
          if (!hiddenChatIdsRef.current.has(child.key)) {
            total += child.val().unread || 0;
          }
        });
        setUnreadCount(total);

        // Instant browser notification on incoming messages (tab hidden)
        if (unreadInitRef.current && total > prevUnreadRef.current) {
          if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            document.hidden
          ) {
            try {
              new Notification("Global", {
                body: t("nav.newMessage"),
                icon: "/assets/images/logo.png",
              });
            } catch (e) {}
          }
        }
        unreadInitRef.current = true;
        prevUnreadRef.current = total;
      }
    );

    return () => {
      unsubscribe();
      unsubHidden();
    };
  }, [user && user.userId]);

  const mobile = width < 500;
  const navbarWidth = width < 600;

  const updateDimensions = () => {
    const width = window.innerWidth;
    setWindowWidth(width);
  };

  const handleLogout = async (e) => {
    logoutUser();
    navigate("/login");
  };

  const handleChange = (e) => {
    setSearch(e.target.value);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    navigate("/search?" + new URLSearchParams({ q: search }));
  };

  const handleSearchIcon = (e) => {
    setSearchIcon(!searchIcon);
  };

  return (
    <Stack
      mb={2}
      className="top-nav"
      sx={{
        borderBottom: 1,
        borderColor: "divider",
        pb: 1,
        display: hideOnLg ? { xs: "none", md: "none", lg: "none" } : { xs: "none", md: "flex", lg: "none" },
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{
          pt: 2,
          pb: 0,
        }}
        spacing={!mobile ? 2 : 0}
      >
        <HorizontalStack>
          <Logo
            height={mobile ? 30 : 44}
            showText={!mobile}
            onClick={() => navigate("/")}
          />
        </HorizontalStack>

        {!navbarWidth && (
          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              size="small"
              label={t("nav.searchPosts")}
              sx={{ flexGrow: 1, maxWidth: 300 }}
              onChange={handleChange}
              value={search}
            />
          </Box>
        )}

        <HorizontalStack>
          {mobile && (
            <IconButton onClick={handleSearchIcon} aria-label={t("nav.search")}>
              <MagnifyingGlass size={24} />
            </IconButton>
          )}

          <IconButton component={Link} to={"/"} aria-label={t("nav.home")}>
            <MsIcon name="home" />
          </IconButton>
          {user ? (
            <>
              <IconButton
                component={Link}
                to={"/messages"}
                aria-label={
                  unreadCount > 0
                    ? t("nav.messengerUnread", { count: unreadCount })
                    : t("nav.messages")
                }
              >
                <Badge badgeContent={unreadCount} color="error">
                  <MsIcon name="send" />
                </Badge>
              </IconButton>
              <IconButton
                component={Link}
                to={"/following"}
                aria-label={t("nav.following")}
              >
                <MsIcon name="group" />
              </IconButton>
              <IconButton
                component={Link}
                to={"/@" + username}
                aria-label={t("common.yourProfile")}
              >
                <UserAvatar width={30} height={30} username={user.username} />
              </IconButton>
              <Button
                onClick={handleLogout}
                sx={{ display: { xs: "none", sm: "inline-flex" }, minWidth: 80 }}
              >
                {t("nav.logout")}
              </Button>
              <IconButton
                onClick={handleLogout}
                aria-label={t("nav.logout")}
                sx={{ display: { xs: "inline-flex", sm: "none" } }}
              >
                <MsIcon name="logout" />
              </IconButton>
            </>
          ) : (
            <>
              <Button variant="text" sx={{ minWidth: 80 }} href="/signup">
                {t("auth.signup")}
              </Button>
              <Button variant="text" sx={{ minWidth: 65, mt: -4 }} href="/login">
                {t("auth.login")}
              </Button>
            </>
          )}
        </HorizontalStack>
      </Stack>
      {navbarWidth && searchIcon && (
        <Box component="form" onSubmit={handleSubmit} mt={2}>
          <TextField
            size="small"
            label={t("nav.searchPosts")}
            fullWidth
            onChange={handleChange}
            value={search}
          />
        </Box>
      )}
    </Stack>
  );
};

export default Navbar;
