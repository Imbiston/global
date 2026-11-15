import { IconButton, Stack, Typography } from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useRef, useState } from "react";
import {
  ref,
  query,
  orderByChild,
  limitToLast,
  onValue,
  set,
  remove,
} from "firebase/database";
import ArrowBackIosNew from "@mui/icons-material/ArrowBackIosNew";
import MsIcon from "./MsIcon";
import { Link } from "react-router-dom";
import {
  sendMessage,
  updateMessage,
  deleteMessage,
  markConversationRead,
} from "../api/messages";
import { db } from "../firebase";
import {
  isLoggedIn,
  fetchProfile,
  isStaff,
  OFFICIAL_UID,
} from "../helpers/authHelper";
import { decryptText, ensureMyKeyPair } from "../helpers/e2e";
import { MessageFeedSkeleton } from "./SkeletonLoader";
import Message from "./Message";
import SendMessage from "./SendMessage";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import HorizontalStack from "./util/HorizontalStack";

const messageToJSON = (raw, id) => ({
  id,
  content: raw.text,
  sender: {
    _id: raw.from,
    userId: raw.from,
    username: raw.pseudo || "unknown",
  },
  createdAt: raw.time || 0,
  edited: !!raw.edited,
  deleted: !!raw.deleted,
  replyTo: raw.replyTo || null,
  certRequest: raw.certRequest || null,
  certBoard: raw.certBoard || null,
});

const Messages = (props) => {
  const messagesEndRef = useRef(null);
  const user = isLoggedIn();
  const [messages, setMessages] = useState(null);
  const [loading, setLoading] = useState(true);
  const [replyTo, setReplyTo] = useState(null);
  const [typing, setTyping] = useState(false);
  const [lastReadOther, setLastReadOther] = useState(0);
  const [lastDeliveredOther, setLastDeliveredOther] = useState(0);
  const lastTypingRef = useRef(0);
  const typingTimeoutRef = useRef(null);
  const lastMarkedRef = useRef(0);
  const lastDeliveredWriteRef = useRef(0);
  const decryptSeqRef = useRef(0);
  const pseudoCacheRef = useRef({});
  const keyReadyRef = useRef(null);
  // Pending replies are kept per conversation so switching chats doesn't
  // leak a reply quote into another discussion
  const replyDraftsRef = useRef({});

  const conversation =
    props.conversations &&
    props.conservant &&
    props.getConversation(props.conversations, props.conservant._id);

  const setDirection = (messages) => {
    messages.forEach((message) => {
      if (message.sender._id === user.userId) {
        message.direction = "from";
      } else {
        message.direction = "to";
      }
    });
  };

  const conversationId = conversation && conversation._id;
  const isNewConversation = conversation && conversation.new;
  const recipientUid =
    conversation && conversation.recipient && conversation.recipient._id;
  const isBotChat = recipientUid === OFFICIAL_UID;
  // Only staff may write to the official bot account
  const [canMessageBot, setCanMessageBot] = useState(true);
  useEffect(() => {
    if (!isBotChat || !user) {
      setCanMessageBot(true);
      return;
    }
    isStaff(user.userId || user._id).then((s) => setCanMessageBot(!!s));
  }, [isBotChat, user && (user.userId || user._id)]);
  // Stable key per conversation (recipient uid survives the new->real id swap)
  const replyKey =
    conversation && conversation.recipient && conversation.recipient._id;

  const storeReply = (msg) => {
    if (replyKey) replyDraftsRef.current[replyKey] = msg || null;
    setReplyTo(msg);
  };

  const clearReply = () => {
    if (replyKey) delete replyDraftsRef.current[replyKey];
    setReplyTo(null);
  };

  // Load this conversation's pending reply when switching discussions
  useEffect(() => {
    setReplyTo(
      replyKey ? replyDraftsRef.current[replyKey] || null : null
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replyKey]);

  useEffect(() => {
    if (!conversationId) {
      setMessages(null);
      setLoading(true);
      return;
    }

    if (isNewConversation) {
      setLoading(false);
      setMessages(conversation.messages || []);
      return;
    }

    setLoading(true);

    const messagesQuery = query(
      ref(db, `chats/${conversationId}/msgs`),
      orderByChild("time"),
      limitToLast(50)
    );

    const otherUid = props.conservant._id;

    const unsubscribe = onValue(messagesQuery, (snap) => {
      const seq = ++decryptSeqRef.current;
      const raws = [];
      snap.forEach((child) => {
        raws.push({ id: child.key, ...child.val() });
      });

      // Mark messages from the other participant as "delivered" on our side
      const newestIncoming = raws.reduce(
        (max, raw) =>
          raw.from && raw.from !== user.userId
            ? Math.max(max, raw.time || 0)
            : max,
        0
      );
      if (
        newestIncoming > 0 &&
        newestIncoming > lastDeliveredWriteRef.current
      ) {
        lastDeliveredWriteRef.current = newestIncoming;
        set(
          ref(db, `chats/${conversationId}/delivered/${user.userId}`),
          newestIncoming
        ).catch(() => {});
      }

      (async () => {
        // Make sure our E2E keypair exists before attempting decrypts —
        // session restore calls ensureMyKeyPair without awaiting it.
        if (!keyReadyRef.current) {
          keyReadyRef.current = ensureMyKeyPair(user.userId).then((pub) => {
            if (!pub) keyReadyRef.current = null;
            return pub;
          });
        }
        await keyReadyRef.current;

        // Resolve sender + reply-target pseudos (cached across snapshots)
        const pseudoIds = new Set();
        raws.forEach((raw) => {
          if (raw.from) pseudoIds.add(raw.from);
          if (raw.replyTo && raw.replyTo.from) pseudoIds.add(raw.replyTo.from);
        });
        const pseudoByUid = { ...pseudoCacheRef.current };
        await Promise.all(
          [...pseudoIds].map(async (uid) => {
            if (pseudoByUid[uid]) return;
            const profile = await fetchProfile(uid);
            pseudoByUid[uid] =
              profile && profile.pseudo ? profile.pseudo : uid;
          })
        );
        pseudoCacheRef.current = pseudoByUid;

        const data = await Promise.all(
          raws.map(async (raw) => {
            const msg = messageToJSON(raw, raw.id);
            if (raw.from && pseudoByUid[raw.from]) {
              msg.sender.username = pseudoByUid[raw.from];
            }
            if (!raw.deleted && raw.enc && raw.text) {
              const dec = await decryptText(
                conversationId,
                otherUid,
                user.userId,
                raw.text
              );
              msg.content =
                dec === null
                  ? "Encrypted message — key unavailable on this device"
                  : dec;
            }
            if (
              !raw.deleted &&
              raw.replyTo &&
              raw.replyTo.enc &&
              raw.replyTo.text
            ) {
              const dec = await decryptText(
                conversationId,
                otherUid,
                user.userId,
                raw.replyTo.text
              );
              msg.replyTo = {
                ...raw.replyTo,
                text: dec === null ? "…" : dec,
              };
            }
            // Legacy replies may carry pseudo:"unknown" — fix at render time
            if (
              msg.replyTo &&
              msg.replyTo.from &&
              (!msg.replyTo.pseudo || msg.replyTo.pseudo === "unknown") &&
              pseudoByUid[msg.replyTo.from]
            ) {
              msg.replyTo = {
                ...msg.replyTo,
                pseudo: pseudoByUid[msg.replyTo.from],
              };
            }
            return msg;
          })
        );

        // Ignore stale snapshots if a newer one already decrypted
        if (seq !== decryptSeqRef.current) return;

        data.sort((a, b) => b.createdAt - a.createdAt);
        setDirection(data);
        setMessages(data);
        setLoading(false);

        // Mark conversation as read for the other participant's checkmarks
        const newest = data.length > 0 ? data[0].createdAt : 0;
        if (newest > lastMarkedRef.current) {
          lastMarkedRef.current = newest;
          markConversationRead(user, conversationId);
        }
      })();
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, isNewConversation, props.conservant]);

  // Listen to the other participant's delivered timestamp (double check)
  useEffect(() => {
    if (!conversationId || isNewConversation || !user) {
      setLastDeliveredOther(0);
      return;
    }

    const unsubscribe = onValue(
      ref(db, `chats/${conversationId}/delivered`),
      (snap) => {
        let other = 0;
        snap.forEach((child) => {
          if (child.key !== user.userId) {
            other = Math.max(other, child.val() || 0);
          }
        });
        setLastDeliveredOther(other);
      }
    );

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, isNewConversation]);

  // Typing indicator: listen to chats/{id}/typing for the other participant
  useEffect(() => {
    if (!conversationId || isNewConversation || !user) {
      setTyping(false);
      return;
    }

    const unsubscribe = onValue(
      ref(db, `chats/${conversationId}/typing`),
      (snap) => {
        let someoneTyping = false;
        snap.forEach((child) => {
          const val = child.val();
          if (
            child.key !== user.userId &&
            val &&
            Date.now() - (val.time || 0) < 4000
          ) {
            someoneTyping = true;
          }
        });
        setTyping(someoneTyping);
      }
    );

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, isNewConversation]);

  // Listen to the other participant's last-read timestamp (checkmarks)
  useEffect(() => {
    if (!conversationId || isNewConversation || !user) {
      setLastReadOther(0);
      return;
    }

    const unsubscribe = onValue(
      ref(db, `chats/${conversationId}/lastRead`),
      (snap) => {
        let other = 0;
        snap.forEach((child) => {
          if (child.key !== user.userId) {
            other = Math.max(other, child.val() || 0);
          }
        });
        setLastReadOther(other);
      }
    );

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, isNewConversation]);

  // Remove own typing flag when leaving the conversation
  useEffect(() => {
    return () => {
      if (conversationId && user && !isNewConversation) {
        remove(
          ref(db, `chats/${conversationId}/typing/${user.userId}`)
        ).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const handleTyping = () => {
    if (!conversationId || isNewConversation || !user) return;

    const now = Date.now();
    if (now - lastTypingRef.current < 1500) return;
    lastTypingRef.current = now;

    set(ref(db, `chats/${conversationId}/typing/${user.userId}`), {
      pseudo: user.username,
      time: now,
    }).catch(() => {});

    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      remove(ref(db, `chats/${conversationId}/typing/${user.userId}`)).catch(
        () => {}
      );
    }, 3000);
  };

  useEffect(() => {
    if (messages) {
      scrollToBottom();
    }
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView();
  };

  const handleSendMessage = async (content) => {
    // Bot commands ("/certif"…) get no optimistic bubble — the bot
    // answers with its own message via the realtime listener.
    const isBotCommand =
      isBotChat && /^\/\S+/.test(String(content || "").trim());
    const newMessage = {
      direction: "from",
      content,
      replyTo: replyTo
        ? {
            from: replyTo.sender._id,
            pseudo: replyTo.sender.username,
            text: replyTo.content,
          }
        : null,
      sender: { _id: user.userId, username: user.username },
    };
    clearReply();

    if (!isBotCommand) {
      const newMessages = [newMessage, ...(messages || [])];

      if (isNewConversation) {
        conversation.messages = [...(conversation.messages || []), newMessage];
      }

      props.setConversations([...props.conversations]);

      setMessages(newMessages);
    }

    if (conversationId && !isNewConversation) {
      remove(ref(db, `chats/${conversationId}/typing/${user.userId}`)).catch(
        () => {}
      );
    }

    const data = await sendMessage(user, newMessage, conversation.recipient._id);

    if (data && data.conversationId && isNewConversation) {
      // Replace the temporary "new" conversation with the real RTDB one
      conversation._id = data.conversationId;
      conversation.new = false;
      props.setConversations([...props.conversations]);
    }
  };

  const handleEditMessage = async (message, text) => {
    if (!conversationId || !message.id) return;
    await updateMessage(user, conversationId, message.id, text);
  };

  const handleDeleteMessage = async (message) => {
    if (!conversationId || !message.id) return;
    await deleteMessage(user, conversationId, message.id);
  };

  // Group consecutive deleted messages into a single placeholder
  const displayItems = [];
  (messages || []).forEach((message) => {
    const last = displayItems[displayItems.length - 1];
    if (message.deleted && last && last.type === "deleted") {
      last.count += 1;
    } else if (message.deleted) {
      displayItems.push({ type: "deleted", count: 1 });
    } else {
      displayItems.push({ type: "message", message });
    }
  });

  const deletedLabel = (count) => {
    if (count === 1) return "Message deleted";
    if (count <= 3) return `${count} messages deleted`;
    return "Several messages deleted";
  };

  return props.conservant ? (
    <>
      {messages && conversation && !loading ? (
        <>
          <HorizontalStack
            alignItems="center"
            spacing={2}
            sx={{ px: 2, height: "60px" }}
          >
            {props.mobile && (
              <IconButton
                onClick={() => props.setConservant(null)}
                sx={{ padding: 0 }}
                aria-label="Back to conversations"
              >
                <ArrowBackIosNew />
              </IconButton>
            )}
            <UserAvatar
              username={props.conservant.username}
              height={30}
              width={30}
            />
            <Box>
              <Typography>
                <Link to={"/users/" + props.conservant.username}>
                  <b>{props.conservant.username}</b>
                </Link>
                <CertifiedBadge
                  uid={props.conservant.userId || props.conservant._id}
                  username={props.conservant.username}
                  size={16}
                />
              </Typography>
              {typing && (
                <Typography variant="caption" color="primary.main">
                  is typing…
                </Typography>
              )}
            </Box>
          </HorizontalStack>
          <Box
            sx={{
              height: "calc(100vh - 240px)",
              "@supports (height: 100dvh)": {
                height: "calc(100dvh - 240px)",
              },
            }}
          >
            <Box sx={{ height: "100%" }}>
              <Stack
                sx={{ padding: 2, overflowY: "auto", maxHeight: "100%" }}
                direction="column-reverse"
              >
                <div ref={messagesEndRef} />
                {displayItems.map((item, i) =>
                  item.type === "deleted" ? (
                    <Typography
                      key={"del-" + i}
                      variant="caption"
                      color="text.secondary"
                      sx={{ textAlign: "center", width: "100%", py: 0.5, fontStyle: "italic" }}
                    >
                      {deletedLabel(item.count)}
                    </Typography>
                  ) : (
                    <Message
                      conservant={props.conservant}
                      message={item.message}
                      key={item.message.id || i}
                      status={
                        item.message.direction !== "from"
                          ? null
                          : item.message.createdAt <= lastReadOther
                          ? "read"
                          : item.message.createdAt <= lastDeliveredOther
                          ? "delivered"
                          : "sent"
                      }
                      onReply={() => storeReply(item.message)}
                      onEdit={handleEditMessage}
                      onDelete={handleDeleteMessage}
                    />
                  )
                )}
              </Stack>
            </Box>
          </Box>
          <SendMessage
            onSendMessage={handleSendMessage}
            replyTo={replyTo}
            onCancelReply={clearReply}
            onTyping={handleTyping}
            draftKey={replyKey ? "msg:" + replyKey : "default"}
            disabled={isBotChat && !canMessageBot}
            notice={
              isBotChat && !canMessageBot
                ? "Official account — reserved for the Colibri team"
                : null
            }
          />
        </>
      ) : (
        <Stack sx={{ height: "100%" }} justifyContent="center">
          <MessageFeedSkeleton />
        </Stack>
      )}
    </>
  ) : (
    <Stack
      sx={{ height: "100%" }}
      justifyContent="center"
      alignItems="center"
      spacing={2}
    >
      <MsIcon name="send" size={80} />
      <Typography variant="h5">Colibri Messenger</Typography>
      <Typography color="text.secondary">
        Privately message other users on Colibri
      </Typography>
    </Stack>
  );
};

export default Messages;
