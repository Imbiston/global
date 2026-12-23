import { Grid } from "@mui/material";
import { Box, Container } from "@mui/system";
import React, { useEffect, useRef, useState } from "react";
import Messages from "../Messages";
import Navbar from "../Navbar";
import GridLayout from "../GridLayout";
import UserMessengerEntries from "../UserMessengerEntries";
import {
  getConversations,
  hideConversation,
} from "../../api/messages";
import { getUser } from "../../api/users";
import { isLoggedIn } from "../../helpers/authHelper";
import { setPageTitle } from "../../helpers/pageTitle";
import { useI18n } from "../../helpers/i18n";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import { db } from "../../firebase";

const TYPING_FRESH_MS = 4000;

const MessengerView = () => {
  const { t } = useI18n();
  const [conservant, setConservant] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [typingMap, setTypingMap] = useState({});
  const [loading, setLoading] = useState(true);
  const hiddenIdsRef = useRef(new Set());
  // Mirrors the open conversation so the realtime refetch (whose callback
  // is captured once at mount) always sees the current selection.
  const conservantRef = useRef(null);
  const [width, setWindowWidth] = useState(0);
  const mobile = width < 800;
  // Large screens get the 3-column layout: LeftNav | messenger | sidebar
  const isLarge = width >= 1200;
  const user = isLoggedIn();
  const location = useLocation();
  const { state } = location;
  const navigate = useNavigate();
  const { username: routeUsername } = useParams();
  const newConservant = state && state.user;

  // Keeps the URL in sync with the opened conversation:
  // /messages/<username> for a chat, /messages for the list.
  const ensureConservantConversation = (recipient) => {
    const uid = recipient && (recipient._id || recipient.userId);
    if (!uid) return;
    setConversations((prev) => {
      const exists = prev.some(
        (c) =>
          c.recipient &&
          (c.recipient._id || c.recipient.userId) === uid
      );
      if (exists) return prev;
      // Brand-new discussion: no userChats entry exists yet, so keep a
      // local placeholder until the first message creates the real chat.
      return [{ _id: uid, recipient, new: true, messages: [] }, ...prev];
    });
  };

  const selectConservant = (recipient) => {
    conservantRef.current = recipient || null;
    setConservant(recipient);
    if (recipient && recipient.username) {
      // Make sure a conversation entry exists, otherwise the chat area
      // stays stuck on its loading skeleton for a brand-new discussion.
      ensureConservantConversation(recipient);
      navigate(`/messages/${recipient.username}`);
    } else {
      navigate("/messages");
    }
  };

  // Keep the ref in step with state changes triggered elsewhere.
  useEffect(() => {
    conservantRef.current = conservant;
  }, [conservant]);

  // Browser tab shows "Chat with @pseudo" for the open chat
  useEffect(() => {
    setPageTitle(
      conservant && conservant.username
        ? t("messenger.chatWith", { username: conservant.username })
        : t("nav.messages")
    );
  }, [conservant && conservant.username]);

  const getConversation = (conversations, conservantId) => {
    if (!conservantId) return undefined;
    for (let i = 0; i < conversations.length; i++) {
      const conversation = conversations[i];
      const recipient = conversation.recipient;
      if (recipient && (recipient._id || recipient.userId) === conservantId) {
        return conversation;
      }
    }
  };

  const fetchConversations = async () => {
    let conversations = await getConversations(user);
    // Guard against stale in-flight fetches repopulating just-hidden chats
    conversations = conversations.filter(
      (c) => !hiddenIdsRef.current.has(c._id)
    );
    if (newConservant) {
      conservantRef.current = newConservant;
      setConservant(newConservant);
      if (!getConversation(conversations, newConservant._id || newConservant.userId)) {
        const newConversation = {
          _id: newConservant._id || newConservant.userId,
          recipient: newConservant,
          new: true,
          messages: [],
        };
        conversations = [newConversation, ...conversations];
      }
    }

    // Keep the conversation currently open, even when it has no messages
    // yet (a refetch must not drop the placeholder and leave the chat area
    // stuck on its loading skeleton).
    const active = conservantRef.current;
    const activeUid = active && (active._id || active.userId);
    if (
      activeUid &&
      !conversations.some(
        (c) =>
          c.recipient && (c.recipient._id || c.recipient.userId) === activeUid
      )
    ) {
      conversations = [
        { _id: activeUid, recipient: active, new: true, messages: [] },
        ...conversations,
      ];
    }

    setConversations(conversations);
    setLoading(false);
  };

  const handleCloseConversation = async (conversation) => {
    if (conversation && !conversation.new && user) {
      // Optimistic: mark hidden immediately so a concurrent fetch can't
      // resurrect this chat while the write is in flight
      hiddenIdsRef.current.add(conversation._id);
      await hideConversation(user, conversation._id);
    }

    setConversations(
      conversations.filter((c) => c._id !== conversation._id)
    );

    if (
      conservant &&
      conservant.username === conversation.recipient.username
    ) {
      selectConservant(null);
    }
  };

  useEffect(() => {
    fetchConversations();

    if (!user) return;

    const unsubscribe = onValue(
      ref(db, `postit/userChats/${user.userId}`),
      () => fetchConversations()
    );

    // Mirror hiddenChats in realtime so fetches always filter correctly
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

    return () => {
      unsubscribe();
      unsubHidden();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to typing indicators for every conversation
  useEffect(() => {
    const unsubs = conversations
      .filter((c) => !c.new)
      .map((conversation) =>
        onValue(ref(db, `chats/${conversation._id}/typing`), (snap) => {
          let typingPseudo = null;
          snap.forEach((child) => {
            const val = child.val();
            if (
              child.key !== user.userId &&
              val &&
              Date.now() - (val.time || 0) < TYPING_FRESH_MS
            ) {
              typingPseudo = val.pseudo || t("messenger.someone");
            }
          });
          setTypingMap((prev) => ({ ...prev, [conversation._id]: typingPseudo }));
        })
      );

    return () => unsubs.forEach((unsub) => unsub());
  }, [conversations]);

  // URL -> opened conversation (deep link, refresh, back button)
  useEffect(() => {
    if (!routeUsername) {
      if (location.pathname === "/messages" && conservant) {
        conservantRef.current = null;
        setConservant(null);
      }
      return;
    }
    if (conservant && conservant.username === routeUsername) return;

    const conversation = conversations.find(
      (c) => c.recipient && c.recipient.username === routeUsername
    );
    if (conversation) {
      conservantRef.current = conversation.recipient;
      setConservant(conversation.recipient);
      return;
    }
    if (loading) return;

    let cancelled = false;
    getUser({ id: routeUsername }).then((data) => {
      if (!cancelled && data && data.user) {
        conservantRef.current = data.user;
        setConservant(data.user);
        // A brand-new discussion has no userChats entry yet: create the
        // local placeholder so Messages doesn't show its skeleton forever.
        ensureConservantConversation(data.user);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeUsername, conversations, loading, location.pathname]);

  useEffect(() => {
    updateDimensions();

    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  const updateDimensions = () => {
    const width = window.innerWidth;
    setWindowWidth(width);
  };

  const messengerCard = (
    <Box
      sx={
        isLarge
          ? { height: "100%", bgcolor: "background.default" }
          : { bgcolor: "background.default" }
      }
    >
      <Grid
        container
        sx={{
          // Mobile: leave room for the top navbar AND the bottom menu bar
          // (which now stays visible inside a conversation).
          height: isLarge ? "100%" : "calc(100vh - 174px)",
          "@supports (height: 100dvh)": {
            height: isLarge
              ? "100%"
              : "calc(100dvh - 174px - env(safe-area-inset-bottom, 0px))",
          },
        }}
        alignItems="stretch"
      >
        {!mobile ? (
          <>
            <Grid
              item
              sm={5}
              md={4}
              sx={{
                borderRight: 1,
                borderColor: "divider",
                height: "100%",
                minWidth: 0,
              }}
            >
              <UserMessengerEntries
                conservant={conservant}
                conversations={conversations}
                setConservant={selectConservant}
                loading={loading}
                onCloseConversation={handleCloseConversation}
                typingMap={typingMap}
              />
            </Grid>

            <Grid item sm={7} md={8} sx={{ height: "100%", minWidth: 0 }}>
              <Messages
                conservant={conservant}
                conversations={conversations}
                setConservant={selectConservant}
                setConversations={setConversations}
                getConversation={getConversation}
              />
            </Grid>
          </>
        ) : !conservant ? (
          <Grid
            item
            xs={12}
            sx={{
              borderRight: 1,
              borderColor: "divider",
              height: "100%",
            }}
          >
            <UserMessengerEntries
              conservant={conservant}
              conversations={conversations}
              setConservant={selectConservant}
              loading={loading}
              onCloseConversation={handleCloseConversation}
              typingMap={typingMap}
            />
            <Box sx={{ display: "none" }}>
              <Messages
                conservant={conservant}
                conversations={conversations}
                setConservant={selectConservant}
                setConversations={setConversations}
                getConversation={getConversation}
              />
            </Box>
          </Grid>
        ) : (
          <Grid item xs={12} sx={{ height: "100%" }}>
            <Messages
              conservant={conservant}
              conversations={conversations}
              setConservant={selectConservant}
              setConversations={setConversations}
              getConversation={getConversation}
              mobile
            />
          </Grid>
        )}
      </Grid>
    </Box>
  );

  return (
    <>
      {isLarge ? (
        <GridLayout left={messengerCard} flush />
      ) : (
        <Container component="main">
          <Navbar />
          {messengerCard}
        </Container>
      )}
    </>
  );
};

export default MessengerView;
