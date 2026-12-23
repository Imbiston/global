// Browser side of the media safety check: draws an image (or a video frame)
// on a canvas and reports sensitive media to the staff queue.
// The pixel analysis itself lives in mediaSafetyCore.js.

import { ref, set } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "./authHelper";
import { analyzePixels, THRESHOLDS } from "./mediaSafetyCore";

export { THRESHOLDS };

const SAMPLE = 96; // analysis resolution: fast and enough for large regions

const drawToCanvas = (el) => {
  const w = el.naturalWidth || el.videoWidth || el.width || 0;
  const h = el.naturalHeight || el.videoHeight || el.height || 0;
  if (!w || !h || Math.min(w, h) < THRESHOLDS.minSize) return null;
  const scale = Math.min(1, SAMPLE / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(el, 0, 0, cw, ch);
  } catch (e) {
    return null; // cross-origin media: cannot inspect it
  }
  return { ctx, cw, ch };
};

// Works for <img> and <video> elements.
export const analyzeMediaElement = (el) => {
  const drawn = drawToCanvas(el);
  if (!drawn) {
    return { verdict: "safe", nudityScore: 0, goreScore: 0, skipped: true };
  }
  const { ctx, cw, ch } = drawn;
  let imageData;
  try {
    imageData = ctx.getImageData(0, 0, cw, ch);
  } catch (e) {
    return { verdict: "safe", nudityScore: 0, goreScore: 0, skipped: true };
  }
  return analyzePixels({ data: imageData.data, width: cw, height: ch });
};

// Automatically reports a post whose media looks sensitive. The entry lands in
// the existing admin report queue (postit/postReports), read by the staff panel.
export const reportSensitiveMedia = async (postId, result) => {
  const user = isLoggedIn();
  if (!postId || !user || !user.userId) return false;
  const reasons = [];
  if (result.nudityScore >= THRESHOLDS.reviewSkin) reasons.push("possible nudity");
  if (result.goreScore >= THRESHOLDS.reviewGore) reasons.push("possible gore");
  if (!reasons.length) reasons.push("doubtful media");
  const reason =
    "Auto media check: " +
    reasons.join(", ") +
    ` (skin ${Math.round(result.nudityScore * 100)}%, red ${Math.round(
      result.goreScore * 100
    )}%)`;
  try {
    await set(ref(db, `postit/postReports/${postId}/${user.userId}`), {
      postId,
      reporterUid: user.userId,
      reporter: "media-safety",
      createdAt: Date.now(),
      reason: reason.slice(0, 200),
    });
    return true;
  } catch (e) {
    return false;
  }
};
