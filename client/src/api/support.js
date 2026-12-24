import { get, push, ref, update } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn, isStaff } from "../helpers/authHelper";
import { friendlyError } from "../helpers/errorMessages";

export const SUPPORT_CATEGORIES = [
  "account",
  "security",
  "moderation",
  "content",
  "bug",
  "feature",
  "privacy",
  "other",
];

export const createSupportTicket = async ({ subject, category, message }) => {
  const user = isLoggedIn();
  const uid = user && (user.userId || user._id);
  if (!uid) return { error: "Not logged in" };
  const cleanSubject = String(subject || "").trim().slice(0, 120);
  const cleanMessage = String(message || "").trim().slice(0, 2000);
  const cleanCategory = SUPPORT_CATEGORIES.includes(category) ? category : "other";
  if (!cleanSubject) return { error: "Subject required" };
  if (!cleanMessage) return { error: "Message required" };
  try {
    const ticketRef = push(ref(db, `postit/supportTickets/${uid}`));
    await update(ticketRef, {
      subject: cleanSubject,
      category: cleanCategory,
      message: cleanMessage,
      createdAt: Date.now(),
      status: "open",
      uid,
      username: user.username || "",
    });
    return { success: true, id: ticketRef.key };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

export const getMySupportTickets = async () => {
  const user = isLoggedIn();
  const uid = user && (user.userId || user._id);
  if (!uid) return [];
  try {
    const snap = await get(ref(db, `postit/supportTickets/${uid}`));
    if (!snap.exists()) return [];
    const rows = [];
    snap.forEach((child) => rows.push({ id: child.key, ...(child.val() || {}) }));
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return rows;
  } catch (e) {
    console.log("support tickets read failed", e);
    return [];
  }
};

export const getAllSupportTickets = async (user) => {
  const uid = user && (user.userId || user._id);
  if (!uid) return { error: "Not logged in" };
  const staffOk = user.isAdmin || (await isStaff(uid));
  if (!staffOk) return { error: "Not authorized" };
  try {
    const snap = await get(ref(db, "postit/supportTickets"));
    const rows = [];
    if (snap.exists()) {
      snap.forEach((userSnap) => {
        const ownerUid = userSnap.key;
        userSnap.forEach((ticketSnap) => {
          rows.push({ id: ticketSnap.key, ownerUid, ...(ticketSnap.val() || {}) });
        });
      });
    }
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return { data: rows };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

export const updateSupportTicketStatus = async (user, ownerUid, ticketId, status) => {
  const uid = user && (user.userId || user._id);
  if (!uid) return { error: "Not logged in" };
  const staffOk = user.isAdmin || (await isStaff(uid));
  if (!staffOk) return { error: "Not authorized" };
  const allowed = ["open", "pending", "resolved"];
  if (!allowed.includes(status)) return { error: "Invalid status" };
  try {
    await update(ref(db, `postit/supportTickets/${ownerUid}/${ticketId}`), {
      status,
      updatedAt: Date.now(),
      updatedBy: uid,
    });
    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};

export const replyToSupportTicket = async (user, ownerUid, ticketId, message) => {
  const uid = user && (user.userId || user._id);
  if (!uid) return { error: "Not logged in" };
  const staffOk = user.isAdmin || (await isStaff(uid));
  if (!staffOk) return { error: "Not authorized" };
  const clean = String(message || "").trim().slice(0, 2000);
  if (!clean) return { error: "Message required" };
  try {
    const replyRef = push(ref(db, `postit/supportTickets/${ownerUid}/${ticketId}/replies`));
    await update(replyRef, {
      message: clean,
      at: Date.now(),
      by: uid,
      byName: user.username || "",
      staff: true,
    });
    await update(ref(db, `postit/supportTickets/${ownerUid}/${ticketId}`), {
      status: "pending",
      updatedAt: Date.now(),
      updatedBy: uid,
    });
    return { success: true };
  } catch (err) {
    return { error: friendlyError(err) };
  }
};
