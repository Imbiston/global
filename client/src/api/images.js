import { ref, push, set, get, remove } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";
import { friendlyError } from "../helpers/errorMessages";
import { hitRateLimit, rateLimitError } from "../helpers/rateLimit";

const P = "postit";

// Images are hosted on Imgur (free, CORS-enabled API) so posts get REAL
// image URLs (https://i.imgur.com/<id>.webp) that work in any browser /
// markdown / external embed. Requires REACT_APP_IMGUR_CLIENT_ID (free at
// api.imgur.com). If Imgur is not configured or fails, we fall back to
// storing a compressed base64 copy in RTDB served at
// https://glo-bal.vercel.app/img/<id>.
export const IMAGE_BASE_URL = "https://glo-bal.vercel.app/i/";
const IMGUR_API = "https://api.imgur.com/3/image";
const IMGUR_CLIENT_ID = process.env.REACT_APP_IMGUR_CLIENT_ID || "";

const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB source file
const MAX_DIMENSION = 1600;
const MAX_BASE64_LENGTH = 480000; // ~360 KB binary — RTDB fallback cap

const IMG_ID_REGEX = /\/(?:img|i)\/([A-Za-z0-9_-]{8,40})/;

export const imageIdFromUrl = (url) => {
  const match = typeof url === "string" && url.match(IMG_ID_REGEX);
  return match ? match[1] : null;
};

const loadBitmap = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Cannot decode image"));
    };
    img.src = url;
  });

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

// Re-encode through a canvas: strips metadata, neutralizes SVG/script
// payloads, caps dimensions and guarantees a small WebP/JPEG payload.
const compressImage = async (file) => {
  const img = await loadBitmap(file);

  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight)
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  // White background so transparent PNGs don't turn black
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  let blob = await canvasToBlob(canvas, "image/webp", 0.85);
  let mime = "image/webp";
  if (!blob || !blob.type.startsWith("image/webp")) {
    blob = await canvasToBlob(canvas, "image/jpeg", 0.85);
    mime = "image/jpeg";
  }

  // Still too big for the RTDB fallback: drop quality, then shrink once
  const shrink = async (target, factor, quality) => {
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.round(w * factor));
    small.height = Math.max(1, Math.round(h * factor));
    const sctx = small.getContext("2d");
    sctx.fillStyle = "#ffffff";
    sctx.fillRect(0, 0, small.width, small.height);
    sctx.drawImage(canvas, 0, 0, small.width, small.height);
    const b = await canvasToBlob(small, target, quality);
    return b || blob;
  };

  if (blob && blob.size > 400 * 1024) {
    blob = await shrink(mime, 1, 0.65);
  }
  if (blob && blob.size > 400 * 1024) {
    blob = await shrink(mime, 0.6, 0.7);
  }
  if (!blob) throw new Error("Cannot compress image");

  return { blob, mime, width: w, height: h };
};

const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("Cannot read image"));
    reader.readAsDataURL(blob);
  });

// Primary host: Imgur — free anonymous uploads, CORS-enabled, returns a
// direct i.imgur.com URL. Needs a (free) client_id in .env.
const uploadToImgur = async (blob, mime) => {
  if (!IMGUR_CLIENT_ID) throw new Error("imgur not configured");
  const ext = mime === "image/webp" ? "webp" : "jpg";
  const form = new FormData();
  form.append("image", blob, `wouaff-image.${ext}`);
  const res = await fetch(IMGUR_API, {
    method: "POST",
    headers: { Authorization: "Client-ID " + IMGUR_CLIENT_ID },
    body: form,
  });
  const json = await res.json();
  const link = json && json.data && json.data.link;
  if (!link || !/^https?:\/\//i.test(link)) {
    throw new Error(
      "Image host error: " +
        ((json && json.data && json.data.error) ||
          (json && json.error) ||
          "upload failed")
    );
  }
  return link;
};

// Fallback host: compressed base64 inside RTDB, served at /img/<id>.
const uploadToRtdb = async (blob, mime, width, height) => {
  const data = await blobToBase64(blob);
  if (data.length > MAX_BASE64_LENGTH) {
    throw new Error("Image too large even after compression");
  }
  const user = isLoggedIn();
  const newRef = push(ref(db, `${P}/images`));
  await set(newRef, {
    data,
    mime,
    width,
    height,
    owner: user.userId,
    createdAt: Date.now(),
  });
  return IMAGE_BASE_URL + newRef.key;
};

// Shrink a compressed blob until its base64 form fits the RTDB fallback cap.
const shrinkToFit = async (blob, mime, width, height) => {
  let current = { blob, width, height };
  let factor = 0.7;
  for (let i = 0; i < 4 && current.blob.size * (4 / 3) > MAX_BASE64_LENGTH; i++) {
    const w = Math.max(1, Math.round(current.width * factor));
    const h = Math.max(1, Math.round(current.height * factor));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(await loadBitmap(current.blob), 0, 0, w, h);
    const next = await canvasToBlob(canvas, mime, 0.7);
    if (!next) break;
    current = { blob: next, width: w, height: h };
    factor = 0.8;
  }
  return current;
};

const validateImageFile = (file) => {
  const user = isLoggedIn();
  if (!user) return "Not logged in";
  if (!file || !file.type || !file.type.startsWith("image/")) {
    return "File must be an image";
  }
  if (file.size > MAX_INPUT_BYTES) return "Image must be under 10 MB";
  return null;
};

// Profile pictures / banners: same as post images — the compressed image is
// saved as base64 inside Global's database and referenced by its /i/<id> URL.
// Never sent to a third-party host.
export const uploadGlobalImage = async (file) => {
  const rl = hitRateLimit("uploadImage", 20, 60 * 60 * 1000);
  if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

  const invalid = validateImageFile(file);
  if (invalid) return { error: invalid };

  try {
    const { blob, mime, width, height } = await compressImage(file);
    const fitted = await shrinkToFit(blob, mime, width, height);
    const url = await uploadToRtdb(fitted.blob, mime, fitted.width, fitted.height);
    return { url };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

// Upload a user-picked image: compress -> host (catbox, RTDB fallback)
// -> return the public URL to embed with ![](url).
export const uploadPostImage = async (file) => {
  const rl = hitRateLimit("uploadImage", 20, 60 * 60 * 1000);
  if (!rl.allowed) return { error: rateLimitError(rl.retryAfterSec) };

  const user = isLoggedIn();
  if (!user) return { error: "Not logged in" };

  if (!file || !file.type || !file.type.startsWith("image/")) {
    return { error: "File must be an image" };
  }
  if (file.size > MAX_INPUT_BYTES) {
    return { error: "Image must be under 10 MB" };
  }

  try {
    const { blob, mime, width, height } = await compressImage(file);
    // Imgur is only attempted when a client_id is configured — every
    // anonymous file host either lacks CORS or requires an API key, so
    // the RTDB fallback is the default path.
    if (IMGUR_CLIENT_ID) {
      try {
        const url = await uploadToImgur(blob, mime);
        return { url };
      } catch (imgurErr) {
        console.log("imgur upload failed, falling back to RTDB", imgurErr);
      }
    }
    const url = await uploadToRtdb(blob, mime, width, height);
    return { url };
  } catch (err) {
    console.log(err);
    return { error: friendlyError(err) };
  }
};

export const getPostImage = async (id) => {
  const snap = await get(ref(db, `${P}/images/${id}`));
  if (!snap.exists()) return null;
  const val = snap.val();
  if (!val || !val.data || !val.mime) return null;
  return {
    url: `data:${val.mime};base64,${val.data}`,
    width: val.width || null,
    height: val.height || null,
  };
};

// Remove every /img/<id> referenced in a text blob (RTDB-hosted images
// only — external URLs can't be deleted). Best-effort.
export const deleteImagesInText = async (text) => {
  if (!text || typeof text !== "string") return;
  const ids = new Set();
  const re = /\/img\/([A-Za-z0-9_-]{8,40})/g;
  let m;
  while ((m = re.exec(text)) !== null) ids.add(m[1]);
  await Promise.all(
    [...ids].map((id) => remove(ref(db, `${P}/images/${id}`)).catch(() => {}))
  );
};
