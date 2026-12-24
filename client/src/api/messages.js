import {
  ref,
  get,
  set,
  push,
  remove,
  update,
  increment,
  query,
  orderByChild,
  limitToLast,
} from "firebase/database";
import { db } from "../firebase";
import { friendlyError } from "../helpers/errorMessages";
import {
  fetchProfile,
  profileToUser,
  isStaff,
  OFFICIAL_UID,
} from "../helpers/authHelper";
import { encryptText, decryptText, ensureMyKeyPair } from "../helpers/e2e";
import { hitRateLimit, rateLimitError } from "../helpers/rateLimit";
import { normalizePrivacy, canMessage } from "../helpers/privacy";
import { isBlocked } from "../helpers/blocks";
import { notifyUser } from "./notifications";
import { getRelationship } from "./follows";

const P = "postit";
const BOT_UID = OFFICIAL_UID;

// ensureMyKeyPair hits RTDB every call — memoize per uid, retry on failure
const keyReadyCache = new Map();
const ensureKeys = async (uid) => {
  if (!uid) return null;
  if (!keyReadyCache.has(uid)) {
    keyReadyCache.set(uid, ensureMyKeyPair(uid));
  }
  const result = await keyReadyCache.get(uid);
  if (!result) keyReadyCache.delete(uid);
  return result;
};

const conversationIdFor = (uid1, uid2) => [uid1, uid2].sort().join("_");

// A direct conversation id is exactly "uidA_uidB" (Firebase UIDs never
// contain "_"). Anything else is not a real DM and must be ignored.
export const isDirectChatId = (chatId) => {
  const parts = String(chatId || "").split("_");
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0;
};

const otherParticipant = (chatId, uid) => {
  if (!isDirectChatId(chatId)) return null;
  return chatId.split("_").find((part) => part !== uid) || null;
};

const messageToJSON = (raw, pseudoByUid) => ({
  content: raw.text,
  sender: {
    _id: raw.from,
    userId: raw.from,
    username: (pseudoByUid && pseudoByUid[raw.from]) || "unknown",
  },
  createdAt: raw.time || 0,
  edited: !!raw.edited,
  deleted: !!raw.deleted,
  replyTo: raw.replyTo || null,
  certRequest: raw.certRequest || null,
  certBoard: raw.certBoard || null,
});

const getConversations = async (user) => {
  try {
    await ensureKeys(user.userId);
    const snap = await get(ref(db, `${P}/userChats/${user.userId}`));
    const hiddenSnap = await get(
      ref(db, `${P}/hiddenChats/${user.userId}`)
    );

    const hiddenIds = new Set();
    if (hiddenSnap.exists()) {
      hiddenSnap.forEach((child) => {
        hiddenIds.add(child.key);
      });
    }

    if (!snap.exists()) {
      return [];
    }

    const entries = [];
    snap.forEach((child) => {
      // Ignore forged entries: only real two-participant chats are shown.
      if (!hiddenIds.has(child.key) && isDirectChatId(child.key)) {
        entries.push({ chatId: child.key, ...child.val() });
      }
    });

    // Resolve profiles, last message and E2E decryption in parallel — this
    // runs on every incoming message, so it must stay fast. The preview is
    // derived from chats/{chatId}/msgs instead of duplicated in userChats.
    const otherByChat = new Map();
    const lastByChat = new Map();
    await Promise.all(
      entries.map(async (entry) => {
        const otherUid = otherParticipant(entry.chatId, user.userId);
        if (!otherUid) return;

        const [profile, lastSnap] = await Promise.all([
          fetchProfile(otherUid),
          get(
            query(
              ref(db, `chats/${entry.chatId}/msgs`),
              orderByChild("time"),
              limitToLast(1)
            )
          ),
        ]);
        otherByChat.set(entry.chatId, { otherUid, profile });
        let lastMsg = null;
        lastSnap.forEach((child) => {
          lastMsg = child.val();
        });
        lastByChat.set(entry.chatId, lastMsg);
      })
    );

    const conversations = await Promise.all(
      entries.map(async (entry) => {
        const meta = otherByChat.get(entry.chatId);
        if (!meta) return null;
        const { otherUid, profile } = meta;

        let recipient;
        if (profile && profile.pseudo) {
          recipient = profileToUser(otherUid, profile);
        } else {
          recipient = {
            _id: otherUid,
            userId: otherUid,
            username: otherUid,
            biography: "",
          };
        }

        // Derive the preview from the latest stored message (no duplicate copy
        // in userChats). Decrypt if E2E encrypted.
        const lastMsg = lastByChat.get(entry.chatId);
        let lastMessage = "";
        let lastMessageAt = entry.lastMessageAt || 0;
        if (lastMsg) {
          lastMessageAt =
            typeof lastMsg.time === "number" ? lastMsg.time : lastMessageAt;
          if (lastMsg.deleted === true) {
            lastMessage = "Message deleted";
          } else if (lastMsg.enc && lastMsg.text) {
            const decrypted = await decryptText(
              entry.chatId,
              otherUid,
              user.userId,
              lastMsg.text
            );
            lastMessage =
              decrypted === null ? "Encrypted message" : decrypted;
          } else {
            lastMessage = lastMsg.text || "";
          }
        }

        return {
          _id: entry.chatId,
          recipients: [user.userId, otherUid],
          recipient,
          lastMessageAt,
          lastMessage,
          unread: entry.unread || 0,
        };
      })
    );

    return conversations.filter(Boolean).sort((a, b) => b.lastMessageAt - a.lastMessageAt);
  } catch (err) {
    console.log(err);
    return [];
  }
};

const getMessages = async (user, chatId) => {
  try {
    await ensureKeys(user.userId);
    const messagesQuery = query(
      ref(db, `chats/${chatId}/msgs`),
      orderByChild("time"),
      limitToLast(50)
    );

    const snap = await get(messagesQuery);
    const raws = [];

    if (snap.exists()) {
      snap.forEach((child) => {
        raws.push(child.val());
      });
    }

    // Resolve sender pseudos (at most the 2 chat participants)
    const senderIds = [...new Set(raws.map((m) => m.from).filter(Boolean))];
    const pseudoByUid = {};
    await Promise.all(
      senderIds.map(async (uid) => {
        const profile = await fetchProfile(uid);
        pseudoByUid[uid] = profile && profile.pseudo ? profile.pseudo : uid;
      })
    );

    const otherUid = otherParticipant(chatId, user.userId);
    const messages = await Promise.all(
      raws.map(async (raw) => {
        const msg = messageToJSON(raw, pseudoByUid);
        if (raw.enc && raw.text && otherUid) {
          const dec = await decryptText(chatId, otherUid, user.userId, raw.text);
          msg.content =
            dec === null
              ? "Encrypted message — key unavailable on this device"
              : dec;
        }
        if (
          raw.replyTo &&
          raw.replyTo.enc &&
          raw.replyTo.text &&
          otherUid
        ) {
          const dec = await decryptText(
            chatId,
            otherUid,
            user.userId,
            raw.replyTo.text
          );
          msg.replyTo = { ...msg.replyTo, text: dec === null ? "…" : dec };
        }
        // Legacy replies stored pseudo:"unknown" — resolve from replyTo.from
        if (
          msg.replyTo &&
          msg.replyTo.from &&
          (!msg.replyTo.pseudo || msg.replyTo.pseudo === "unknown")
        ) {
          msg.replyTo.pseudo =
            pseudoByUid[msg.replyTo.from] || msg.replyTo.from;
        }
        return msg;
      })
    );
    messages.sort((a, b) => b.createdAt - a.createdAt);

    return messages;
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

const CERTIFIED_TIER = (v) => {
  if (v === true) return "plus";
  if (v && typeof v === "object") {
    if (v.tier === "verified" || v.tier === "plus") return v.tier;
  }
  return null;
};

// "/certif" staff command: the bot answers with a live certification
// board (pending requests + certified members) inside the DM.
const sendCertBoard = async (user, chatId) => {
  const now = Date.now();
  const [reqSnap, certSnap] = await Promise.all([
    get(ref(db, `${P}/certificationRequests`)),
    get(ref(db, "certifications")),
  ]);

  const requests = [];
  if (reqSnap.exists()) {
    reqSnap.forEach((child) => {
      const v = child.val() || {};
      if (v.status === "pending") {
        requests.push({
          uid: child.key,
          pseudo: v.pseudo || null,
          tier: v.tier === "gold" ? "gold" : "plus",
          status: "pending",
          appliedAt: v.appliedAt || 0,
          reason: v.reason || null,
          proofs: v.proofs || null,
        });
      }
    });
  }

  const certified = [];
  if (certSnap.exists()) {
    certSnap.forEach((child) => {
      const tier = CERTIFIED_TIER(child.val());
      if (tier) certified.push({ uid: child.key, tier });
    });
  }

  const text =
    "Certification dashboard — pending applications and certified members.";
  await push(ref(db, `chats/${chatId}/msgs`), {
    from: BOT_UID,
    time: now,
    text,
    certBoard: { requests, certified },
  });

  const chatEntry = { lastMessageAt: now, botNotify: true };
  await update(ref(db, `${P}/userChats/${user.userId}/${chatId}`), chatEntry).catch(
    () => set(ref(db, `${P}/userChats/${user.userId}/${chatId}`), chatEntry)
  );

  return { success: true, conversationId: chatId, command: true };
};

const sendMessage = async (user, message, recipientId) => {
  try {
    // Anti-spam: cap message bursts per device (server rules still apply)
    const rl = hitRateLimit("sendMessage", 60, 60 * 1000);
    if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

    if (await isBlocked(recipientId)) {
      return { error: "You can't message this user." };
    }

    // Privacy: the recipient may restrict who can message them.
    const recipientProfile = await fetchProfile(recipientId);
    const recipientPrivacy = normalizePrivacy(
      recipientProfile && recipientProfile.privacy
    );
    if (recipientPrivacy.messages !== "everyone") {
      const staff = await isStaff(user.userId);
      if (!staff) {
        const relationship = await getRelationship(user.userId, recipientId);
        if (!canMessage(recipientPrivacy, relationship)) {
          return { error: "This user does not accept messages from you." };
        }
      }
    }

    // Wouaff chatIds are "uidA_uidB"; reuse an existing chat even if the
    // UID order differs from our sorted convention
    let chatId = conversationIdFor(user.userId, recipientId);
    const altChatId = [recipientId, user.userId].join("_");

    if (chatId !== altChatId) {
      const [ownSnap, altSnap] = await Promise.all([
        get(ref(db, `chats/${chatId}`)),
        get(ref(db, `chats/${altChatId}`)),
      ]);
      if (!ownSnap.exists() && altSnap.exists()) {
        chatId = altChatId;
      }
    }

    // The official bot is staff-only: regular users receive its messages
    // but cannot write to it. "/certif" returns the live cert board.
    if (recipientId === BOT_UID) {
      const staff = await isStaff(user.userId);
      if (!staff) {
        return { error: "This account is reserved for the Global team." };
      }
      const cmd = String(message.content || "").trim().toLowerCase();
      if (cmd === "/certif" || cmd === "/certifications") {
        return sendCertBoard(user, chatId);
      }
    }

    const now = Date.now();

    await ensureKeys(user.userId);

    // End-to-end encrypt content + reply quote when the recipient has a key
    const encContent = await encryptText(
      chatId,
      recipientId,
      user.userId,
      message.content
    );

    const msgData = {
      from: user.userId,
      text: encContent || message.content,
      time: now,
      ...(encContent ? { enc: true } : {}),
    };

    if (message.replyTo) {
      const replyText =
        message.replyTo.text || message.replyTo.content || "";
      const encReply = await encryptText(
        chatId,
        recipientId,
        user.userId,
        replyText
      );
      msgData.replyTo = {
        from:
          message.replyTo.from ||
          (message.replyTo.sender && message.replyTo.sender._id),
        pseudo:
          message.replyTo.pseudo ||
          (message.replyTo.sender && message.replyTo.sender.username),
        text: encReply || replyText,
        ...(encReply ? { enc: true } : {}),
      };
    }

    await push(ref(db, `chats/${chatId}/msgs`), msgData);

    const chatEntry = { lastMessageAt: now };

    // Sender entry, recipient unread bump and unhide run in parallel
    const recipRef = ref(db, `${P}/userChats/${recipientId}/${chatId}`);
    // Only notify on the first unread message of a burst (avoid spam).
    const unreadSnap = await get(recipRef).catch(() => null);
    const hadUnread =
      unreadSnap && unreadSnap.exists()
        ? unreadSnap.val().unread || 0
        : 0;
    await Promise.all([
      update(ref(db, `${P}/userChats/${user.userId}/${chatId}`), chatEntry),
      (async () => {
        try {
          await update(recipRef, { ...chatEntry, unread: increment(1) });
        } catch (e) {
          await update(recipRef, chatEntry);
        }
      })(),
      remove(ref(db, `${P}/hiddenChats/${user.userId}/${chatId}`)),
    ]);

    // Message notifications are disabled: only the Messages page/unread badge shows new messages.

    return { success: true, conversationId: chatId };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

const getRawMessage = async (chatId, messageId) => {
  const snap = await get(ref(db, `chats/${chatId}/msgs/${messageId}`));
  return snap.exists() ? snap.val() : null;
};

const updateMessage = async (user, chatId, messageId, text) => {
  try {
    const raw = await getRawMessage(chatId, messageId);
    if (!raw || raw.deleted) {
      return { error: "Message not found" };
    }
    if (raw.from !== user.userId) {
      return { error: "Not authorized to edit this message" };
    }

    const otherUid = otherParticipant(chatId, user.userId);
    const enc = otherUid
      ? await encryptText(chatId, otherUid, user.userId, text)
      : null;
    await update(ref(db, `chats/${chatId}/msgs/${messageId}`), {
      text: enc || text,
      enc: !!enc,
      edited: true,
      editedAt: Date.now(),
    });
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

const deleteMessage = async (user, chatId, messageId) => {
  try {
    const raw = await getRawMessage(chatId, messageId);
    if (!raw || raw.deleted) {
      return { error: "Message not found" };
    }
    if (raw.from !== user.userId) {
      return { error: "Not authorized to delete this message" };
    }

    // Tombstone: keep the node so both sides see "message deleted"
    await update(ref(db, `chats/${chatId}/msgs/${messageId}`), {
      deleted: true,
      deletedAt: Date.now(),
      text: null,
      replyTo: null,
      pseudo: null,
    });
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

// One reaction per member per message; pass null/"" to remove it.
const setMessageReaction = async (user, chatId, messageId, emoji) => {
  try {
    if (!user || !chatId || !messageId) return;
    const path = `chats/${chatId}/reactions/${messageId}/${user.userId}`;
    if (!emoji) {
      await remove(ref(db, path));
    } else {
      await set(ref(db, path), String(emoji).slice(0, 8));
    }
  } catch (err) {
    console.log(err);
  }
};

const markConversationRead = async (user, chatId) => {
  try {
    await set(ref(db, `chats/${chatId}/lastRead/${user.userId}`), Date.now());
    await set(ref(db, `${P}/userChats/${user.userId}/${chatId}/unread`), 0);
  } catch (err) {
    console.log(err);
  }
};

const getTotalUnread = async (user) => {
  try {
    const snap = await get(ref(db, `${P}/userChats/${user.userId}`));
    let total = 0;
    if (snap.exists()) {
      snap.forEach((child) => {
        total += child.val().unread || 0;
      });
    }
    return total;
  } catch (err) {
    console.log(err);
    return 0;
  }
};

const hideConversation = async (user, chatId) => {
  try {
    await set(ref(db, `${P}/hiddenChats/${user.userId}/${chatId}`), true);
    return { success: true };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

export {
  getConversations,
  getMessages,
  sendMessage,
  updateMessage,
  deleteMessage,
  hideConversation,
  markConversationRead,
  setMessageReaction,
  getTotalUnread,
};
