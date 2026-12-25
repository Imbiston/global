import {
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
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
import {
  CaretLeft as ArrowBackIosNew,
  LockKey as LockIcon,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import MsIcon from "./MsIcon";
import NewConversationDialog from "./NewConversationDialog";
import { Link } from "react-router-dom";
import {
  sendMessage,
  updateMessage,
  deleteMessage,
  markConversationRead,
  setMessageReaction,
  isDirectChatId,
} from "../api/messages";
import { db } from "../firebase";
import {
  isLoggedIn,
  fetchProfile,
  isStaff,
  OFFICIAL_UID,
} from "../helpers/authHelper";
import { decryptText, ensureMyKeyPair, getPublicKey, keyFingerprint } from "../helpers/e2e";
import { MessageFeedSkeleton } from "./SkeletonLoader";
import Message from "./Message";
import SendMessage from "./SendMessage";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import HorizontalStack from "./util/HorizontalStack";
import { useI18n } from "../helpers/i18n";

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
  const { t } = useI18n();
  const user = isLoggedIn();
  const [messages, setMessages] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  // Search needs a larger window than the default feed.
  const [messageLimit, setMessageLimit] = useState(50);
  const [reactions, setReactions] = useState({});
  const [loading, setLoading] = useState(true);
  const [replyTo, setReplyTo] = useState(null);
  const [typing, setTyping] = useState(false);
  const [lastReadOther, setLastReadOther] = useState(0);
  const [lastDeliveredOther, setLastDeliveredOther] = useState(0);
  const [safetyNumber, setSafetyNumber] = useState("");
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

  const conservantUid =
    props.conservant && (props.conservant._id || props.conservant.userId);
  // Fall back to a synthetic "new" conversation if the entry is missing.
  // This prevents the chat area from being stuck on its loading skeleton
  // when a discussion is opened before any message exists.
  const conversation =
    props.conservant &&
    props.getConversation &&
    (props.getConversation(props.conversations || [], conservantUid) || {
      _id: conservantUid,
      recipient: props.conservant,
      new: true,
      messages: [],
    });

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
    conversation &&
    conversation.recipient &&
    (conversation.recipient._id || conversation.recipient.userId);
  // Only a real two-participant chat with the official account counts as
  // the bot chat: forged chat ids must not impersonate @Global.
  const isBotChat =
    recipientUid === OFFICIAL_UID && isDirectChatId(conversationId);
  // Only staff may write to the official bot account
  const [canMessageBot, setCanMessageBot] = useState(true);
  useEffect(() => {
    if (!isBotChat || !user) {
      setCanMessageBot(true);
      return;
    }
    isStaff(user.userId || user._id).then((s) => setCanMessageBot(!!s));
  }, [isBotChat, user && (user.userId || user._id)]);
  // Safety number of the other member's public key: compare it out-of-band
  // to detect a substituted key. No secret is stored or sent on this path.
  const safetyPeerUid =
    (props.conservant &&
      (props.conservant._id || props.conservant.userId)) ||
    null;
  useEffect(() => {
    let cancelled = false;
    setSafetyNumber("");
    if (!safetyPeerUid) return undefined;
    getPublicKey(safetyPeerUid).then((pub) => {
      if (!cancelled && pub) keyFingerprint(pub).then((code) => {
        if (!cancelled) setSafetyNumber(code);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [safetyPeerUid]);

  // Stable key per conversation (recipient uid survives the new->real id swap)
  const replyKey =
    conversation &&
    conversation.recipient &&
    (conversation.recipient._id || conversation.recipient.userId);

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
      limitToLast(messageLimit)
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
                  ? t("messages.encryptedUnavailable")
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
  }, [conversationId, isNewConversation, props.conservant, messageLimit]);

  // Reactions live next to the messages so both participants share them.
  useEffect(() => {
    if (!conversationId || isNewConversation) {
      setReactions({});
      return undefined;
    }
    const unsubscribe = onValue(
      ref(db, `chats/${conversationId}/reactions`),
      (snap) => setReactions(snap.exists() ? snap.val() : {})
    );
    return () => unsubscribe();
  }, [conversationId, isNewConversation]);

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

    const data = await sendMessage(
      user,
      newMessage,
      conversation.recipient._id || conversation.recipient.userId
    );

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

  const toggleSearch = () => {
    const next = !searchOpen;
    setSearchOpen(next);
    setSearch("");
    // Widen the loaded window while searching, restore the light feed after.
    setMessageLimit(next ? 500 : 50);
  };

  const handleReact = async (messageId, emoji) => {
    if (!conversationId || !messageId) return;
    await setMessageReaction(user, conversationId, messageId, emoji);
  };

  const searchTerm = search.trim().toLowerCase();
  const visibleMessages = searchTerm
    ? (messages || []).filter(
        (m) =>
          !m.deleted &&
          String(m.content || "").toLowerCase().includes(searchTerm)
      )
    : messages || [];

  // Group consecutive deleted messages into a single placeholder
  const displayItems = [];
  visibleMessages.forEach((message) => {
    const last = displayItems[displayItems.length - 1];
    if (message.deleted && last && last.type === "deleted") {
      last.count += 1;
    } else if (message.deleted) {
      displayItems.push({ type: "deleted", count: 1 });
    } else {
      displayItems.push({ type: "message", message });
    }
  });

  // Group consecutive messages from the same side sent within 5 minutes:
  // only the last one of a group shows the timestamp.
  const GROUP_MS = 60 * 1000;
  displayItems.forEach((item, i) => {
    if (item.type !== "message") return;
    const prev = displayItems[i - 1];
    const current = item.message;
    // The list is rendered column-reverse: the first message of a group in
    // data order is the one shown at the bottom, so it carries the time.
    item.showTime =
      !prev ||
      prev.type !== "message" ||
      prev.message.direction !== current.direction ||
      Math.abs(
        (current.createdAt || 0) - (prev.message.createdAt || 0)
      ) > GROUP_MS;
  });

  const deletedLabel = (count) => {
    if (count === 1) return t("messages.messageDeleted");
    if (count <= 3) return t("messages.messagesDeleted", { count });
    return t("messages.severalMessagesDeleted");
  };

  return props.conservant ? (
    <Stack sx={{ height: "100%", minHeight: 0 }}>
      {conversation && (conversation.new || (messages && !loading)) ? (
        <>
          <HorizontalStack
            alignItems="center"
            spacing={2}
            sx={{ px: 2, height: "60px", flexShrink: 0 }}
          >
            {props.mobile && (
              <IconButton
                onClick={() => props.setConservant(null)}
                sx={{ padding: 0 }}
                aria-label={t("messages.backToConversations")}
              >
                <ArrowBackIosNew size={24} />
              </IconButton>
            )}
            <UserAvatar
              username={props.conservant.username}
              height={30}
              width={30}
            />
            <Box>
              <Typography>
                <Link to={"/@" + props.conservant.username}>
                  <b>{props.conservant.username}</b>
                </Link>
                <CertifiedBadge
                  uid={props.conservant.userId || props.conservant._id}
                  username={props.conservant.username}
                />
              </Typography>
              {typing && (
                <Typography variant="caption" color="primary.main">
                  {t("messages.isTyping")}
                </Typography>
              )}
            </Box>
            {safetyNumber && (
              <Tooltip
                title={t("messages.safetyNumber", { code: safetyNumber })}
              >
                <IconButton aria-label={t("messages.safetyNumber", { code: safetyNumber })}>
                  <LockIcon size={18} />
                </IconButton>
              </Tooltip>
            )}
            <IconButton
              onClick={toggleSearch}
              aria-label={t("messages.searchConversation")}
              sx={{ ml: safetyNumber ? 0 : "auto" }}
            >
              <MagnifyingGlass size={20} />
            </IconButton>
          </HorizontalStack>
          {searchOpen && (
            <Box sx={{ px: 2, pb: 1 }}>
              <TextField
                fullWidth
                size="small"
                autoFocus
                placeholder={t("messages.searchConversation")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {searchTerm && (
                <Typography variant="caption" color="text.secondary">
                  {t("messages.results", { count: visibleMessages.length })}
                </Typography>
              )}
            </Box>
          )}
          <Box sx={{ flex: 1, minHeight: 0 }}>
            <Stack
              sx={{ padding: 2, height: "100%", overflowY: "auto" }}
              direction="column-reverse"
            >
                <div ref={messagesEndRef} />
                {displayItems.map((item, i) =>
                  item.type === "deleted" ? (
                    <Typography
                      key={"del-" + i}
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        textAlign: "center",
                        width: "fit-content",
                        mx: "auto",
                        px: 1,
                        py: 0.5,
                        fontStyle: "italic",
                        bgcolor: "action.hover",
                        borderRadius: 2,
                        cornerShape: "squircle",
                      }}
                    >
                      {deletedLabel(item.count)}
                    </Typography>
                  ) : (
                    <Box
                      key={item.message.id || i}
                      id={"msg-" + (item.message.id || i)}
                      onClick={
                        searchTerm
                          ? () => {
                              const targetId = item.message.id;
                              setSearch("");
                              setTimeout(() => {
                                const el = document.getElementById(
                                  "msg-" + targetId
                                );
                                if (el) {
                                  el.scrollIntoView({
                                    behavior: "smooth",
                                    block: "center",
                                  });
                                }
                              }, 200);
                            }
                          : undefined
                      }
                      sx={searchTerm ? { cursor: "pointer" } : undefined}
                    >
                    <Message
                      conservant={props.conservant}
                      message={item.message}
                      showCertCards={isBotChat}
                      showTime={item.showTime}
                      grouped={
                        i > 0 &&
                        displayItems[i - 1].type === "message" &&
                        displayItems[i - 1].message.direction ===
                          item.message.direction &&
                        Math.abs(
                          (item.message.createdAt || 0) -
                            (displayItems[i - 1].message.createdAt || 0)
                        ) <=
                        60 * 1000
                      }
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
                      reactions={
                        reactions[item.message.id] || null
                      }
                      myReaction={
                        reactions[item.message.id]
                          ? reactions[item.message.id][user.userId] || null
                          : null
                      }
                      onReact={(emoji) =>
                        handleReact(item.message.id, emoji)
                      }
                    />
                    </Box>
                  )
                )}
            </Stack>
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
                ? t("messages.officialReserved")
                : null
            }
          />
        </>
      ) : (
        <Stack sx={{ height: "100%" }} justifyContent="center">
          <MessageFeedSkeleton />
        </Stack>
      )}
    </Stack>
  ) : (
    <Stack
      sx={{ height: "100%" }}
      justifyContent="center"
      alignItems="center"
      spacing={2}
    >
      <MsIcon name="send" size={80} />
      <Typography variant="h5">Global Messenger</Typography>
      <Typography color="text.secondary">
        {t("messages.messengerSubtitle")}
      </Typography>
      <NewConversationDialog onSelect={props.setConservant} />
    </Stack>
  );
};

export default Messages;
