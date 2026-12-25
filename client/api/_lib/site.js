// Shared helpers for the serverless functions (no secret here).
//
// The Realtime Database URL is a public endpoint, not a key; it can be
// overridden with FIREBASE_DATABASE_URL in the Vercel environment.

const dns = require("dns");

const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app";

const siteUrl = () =>
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_URL
    ? "https://" + process.env.VERCEL_URL
    : "https://glo-bal.vercel.app");

// Reads a public path with a timeout (a hanging request must not hang the
// function).
const getJson = async (path, timeoutMs = 5000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${DATABASE_URL}/${path}.json`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

// --- SSRF protection --------------------------------------------------------
// Never let a stored URL make the server reach a local/private address.
const PRIVATE_V4 =
  /^(0|10|127)\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^192\.168\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./;

const isPrivateHost = (hostname) => {
  const host = String(hostname || "").toLowerCase();
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }
  if (PRIVATE_V4.test(host)) return true;
  if (/^\[?::1\]?$/.test(host)) return true;
  if (/^\[?f[cd][0-9a-f]{2}:/i.test(host)) return true;
  if (/^\[?fe80:/i.test(host)) return true;
  return false;
};

// Reject private/link-local/loopback IPs after DNS resolution too, so a
// hostname pointing to 127.0.0.1 or 169.254.169.254 cannot bypass the
// literal-IP check (DNS rebinding).
const isPrivateIp = (ip) => {
  const value = String(ip || "").toLowerCase();
  if (value.startsWith("::ffff:")) return isPrivateIp(value.slice(7));
  return PRIVATE_V4.test(value) || /^::1$|^[fcd][0-9a-f]{2}:|^fe80:/i.test(value);
};

// Returns the URL if it resolves only to public http(s) hosts, else "".
const safeExternalUrl = async (value) => {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.username || url.password) return "";
    if (isPrivateHost(url.hostname)) return "";
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (!/^[a-z0-9.-]+$/i.test(host) && !isPrivateIp(host)) return "";
    const addresses = await Promise.race([
      dns.promises.lookup(host, { all: true }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("dns timeout")), 1500)),
    ]);
    if (!Array.isArray(addresses) || !addresses.length) return "";
    if (addresses.some((a) => isPrivateIp(a.address))) return "";
    return url.href;
  } catch (e) {
    return "";
  }
};

// Security headers for every serverless response (JSON, XML and HTML shells).
const CSP =
  "default-src 'self'; script-src 'self' https://www.google.com https://www.gstatic.com https://apis.google.com https://wouaff.firebaseapp.com https://glo-bal.vercel.app https://*.firebasedatabase.app https://*.firebaseio.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; connect-src 'self' https://www.google.com https://www.gstatic.com https://*.googleapis.com https://*.firebaseio.com https://*.firebasedatabase.app https://wouaff.firebaseapp.com https://glo-bal.vercel.app https://accounts.google.com wss://*.firebasedatabase.app https://api.giphy.com https://api.mymemory.translated.net; media-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'self' https://www.google.com https://wouaff.firebaseapp.com https://accounts.google.com https://apis.google.com; frame-ancestors 'self'";

const setCommonHeaders = (res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Vary", "Origin");
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("Content-Security-Policy", CSP);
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

module.exports = {
  DATABASE_URL,
  siteUrl,
  getJson,
  isPrivateHost,
  safeExternalUrl,
  setCommonHeaders,
  esc,
  textOf,
  firstImage,
};
