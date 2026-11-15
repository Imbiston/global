import { Card, Grid } from "@mui/material";
import { Box, Container } from "@mui/system";
import React, { useEffect, useRef, useState } from "react";
import Messages from "../Messages";
import Navbar from "../Navbar";
import UserMessengerEntries from "../UserMessengerEntries";
import {
  getConversations,
  hideConversation,
} from "../../api/messages";
import { isLoggedIn } from "../../helpers/authHelper";
import { setPageTitle } from "../../helpers/pageTitle";
import { useLocation } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import { db } from "../../firebase";

const TYPING_FRESH_MS = 4000;

const MessengerView = () => {
  const [conservant, setConservant] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [typingMap, setTypingMap] = useState({});
  const [loading, setLoading] = useState(true);
  const hiddenIdsRef = useRef(new Set());
  const [width, setWindowWidth] = useState(0);
  const mobile = width < 800;
  const user = isLoggedIn();
  const { state } = useLocation();
  const newConservant = state && state.user;

  // Browser tab shows "Chat with @pseudo" for the open chat
  useEffect(() => {
    setPageTitle(
      conservant && conservant.username
        ? `Chat with @${conservant.username}`
        : "Messages"
    );
  }, [conservant && conservant.username]);

  const getConversation = (conversations, conservantId) => {
    for (let i = 0; i < conversations.length; i++) {
      const conversation = conversations[i];
      if (conversation.recipient._id === conservantId) {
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
      setConservant(newConservant);
      if (!getConversation(conversations, newConservant._id)) {
        const newConversation = {
          _id: newConservant._id,
          recipient: newConservant,
          new: true,
          messages: [],
        };
        conversations = [newConversation, ...conversations];
      }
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
      setConservant(null);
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
        snap.forEach((child) => ids.add(child.key));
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
              typingPseudo = val.pseudo || "Someone";
            }
          });
          setTypingMap((prev) => ({ ...prev, [conversation._id]: typingPseudo }));
        })
      );

    return () => unsubs.forEach((unsub) => unsub());
  }, [conversations]);

  useEffect(() => {
    updateDimensions();

    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  const updateDimensions = () => {
    const width = window.innerWidth;
    setWindowWidth(width);
  };

  return (
    <Container component="main">
      <Navbar />
      <Box>
        <Card sx={{ padding: 0 }}>
          <Grid
            container
            sx={{
              height: "calc(100vh - 110px)",
              "@supports (height: 100dvh)": {
                height: "calc(100dvh - 110px)",
              },
            }}
            alignItems="stretch"
          >
            {!mobile ? (
              <>
                <Grid
                  item
                  xs={5}
                  sx={{
                    borderRight: 1,
                    borderColor: "divider",
                    height: "100%",
                  }}
                >
                  <UserMessengerEntries
                    conservant={conservant}
                    conversations={conversations}
                    setConservant={setConservant}
                    loading={loading}
                    onCloseConversation={handleCloseConversation}
                    typingMap={typingMap}
                  />
                </Grid>

                <Grid item xs={7} sx={{ height: "100%" }}>
                  <Messages
                    conservant={conservant}
                    conversations={conversations}
                    setConservant={setConservant}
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
                  setConservant={setConservant}
                  loading={loading}
                  onCloseConversation={handleCloseConversation}
                  typingMap={typingMap}
                />
                <Box sx={{ display: "none" }}>
                  <Messages
                    conservant={conservant}
                    conversations={conversations}
                    setConservant={setConservant}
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
                  setConservant={setConservant}
                  setConversations={setConversations}
                  getConversation={getConversation}
                  mobile
                />
              </Grid>
            )}
          </Grid>
        </Card>
      </Box>
    </Container>
  );
};

export default MessengerView;
