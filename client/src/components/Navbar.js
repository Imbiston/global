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
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import Logo from "./Logo";
import Search from "@mui/icons-material/Search";
import UserAvatar from "./UserAvatar";
import HorizontalStack from "./util/HorizontalStack";

const Navbar = () => {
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
        snap.forEach((child) => ids.add(child.key));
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
              new Notification("Colibri", {
                body: "You have a new message",
                icon: "/logo.png",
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
    navigate("/search?" + new URLSearchParams({ search }));
  };

  const handleSearchIcon = (e) => {
    setSearchIcon(!searchIcon);
  };

  return (
    <Stack mb={2}>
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
          <Logo height={mobile ? 32 : 44} onClick={() => navigate("/")} />
        </HorizontalStack>

        {!navbarWidth && (
          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              size="small"
              label="Search for posts..."
              sx={{ flexGrow: 1, maxWidth: 300 }}
              onChange={handleChange}
              value={search}
            />
          </Box>
        )}

        <HorizontalStack>
          {mobile && (
            <IconButton onClick={handleSearchIcon} aria-label="Search">
              <Search />
            </IconButton>
          )}

          <IconButton component={Link} to={"/"} aria-label="Home">
            <MsIcon name="home" />
          </IconButton>
          {user ? (
            <>
              <IconButton
                component={Link}
                to={"/messenger"}
                aria-label={
                  unreadCount > 0
                    ? `Messenger, ${unreadCount} unread messages`
                    : "Messenger"
                }
              >
                <Badge badgeContent={unreadCount} color="error">
                  <MsIcon name="send" />
                </Badge>
              </IconButton>
              <IconButton
                component={Link}
                to={"/users/" + username}
                aria-label="Your profile"
              >
                <UserAvatar width={30} height={30} username={user.username} />
              </IconButton>
              <Button
                onClick={handleLogout}
                sx={{ display: { xs: "none", sm: "inline-flex" }, minWidth: 80 }}
              >
                Logout
              </Button>
              <IconButton
                onClick={handleLogout}
                aria-label="Logout"
                sx={{ display: { xs: "inline-flex", sm: "none" } }}
              >
                <MsIcon name="logout" />
              </IconButton>
            </>
          ) : (
            <>
              <Button variant="text" sx={{ minWidth: 80 }} href="/signup">
                Sign Up
              </Button>
              <Button variant="text" sx={{ minWidth: 65 }} href="/login">
                Login
              </Button>
            </>
          )}
        </HorizontalStack>
      </Stack>
      {navbarWidth && searchIcon && (
        <Box component="form" onSubmit={handleSubmit} mt={2}>
          <TextField
            size="small"
            label="Search for posts..."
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
