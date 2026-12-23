// Shared helpers for the serverless functions (no secret here).
//
// The Realtime Database URL is a public endpoint, not a key; it can be
// overridden with FIREBASE_DATABASE_URL in the Vercel environment.

const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app";

const siteUrl = () =>
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_URL
    ? "https://" + process.env.VERCEL_URL
    : "https://wouaff.web.app");

const getJson = async (path) => {
  const res = await fetch(`${DATABASE_URL}/${path}.json`);
  if (!res.ok) return null;
  return res.json();
};

const esc = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Readable text from a post/bio: no media markdown, no markdown noise.
const textOf = (content) =>
  String(content || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#*_`>~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const firstImage = (content) => {
  const text = String(content || "");
  const md = text.match(/!\[[^\]]*\]\(\s*(https?:\/\/[^)\s]+)/);
  if (md) return md[1];
  const bare = text.match(/https?:\/\/\S+\.(?:png|jpe?g|gif|webp)(?:\?\S*)?/i);
  return bare ? bare[0] : "";
};

module.exports = { DATABASE_URL, siteUrl, getJson, esc, textOf, firstImage };
