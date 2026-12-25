// Shared text validation for profile fields.
//
// - `looksLikeUrl` detects a link (with or without protocol) without
//   matching @mentions, which are allowed in the bio.
// - `normalizeWebsite` accepts a bare domain and returns a real http(s) URL,
//   or `{ ok: false }` when the value is not a valid website.

const COMMON_TLDS = new Set(
  (
    "com net org io co fr uk us de es it ca au jp cn ru br in nl be ch se no " +
    "fi dk pl pt gr tr mx ar cl za gg me tv app dev xyz info biz online site " +
    "store shop link ly to cc ai edu gov mil tech live news blog page website " +
    "space top club pro name mobi asia eu"
  ).split(" ")
);

const DOMAIN_LIKE = /(^|[^a-z0-9@])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24})\b/gi;

export const looksLikeUrl = (text) => {
  if (typeof text !== "string" || !text.trim()) return false;

  // Explicit links: http(s)://... or www....
  if (/(?:https?:\/\/|www\.)\S+/i.test(text)) return true;

  // Bare domains: only reject when the ending looks like a real TLD,
  // so dotted usernames such as "john.doe" still work. Mentions like
  // "@john.doe" are skipped so @ handles stay allowed in the bio.
  DOMAIN_LIKE.lastIndex = 0;
  let match;
  while ((match = DOMAIN_LIKE.exec(text)) !== null) {
    const candidate = match[2];
    const tld = candidate.split(".").pop().toLowerCase();
    if (COMMON_TLDS.has(tld)) return true;
  }
  return false;
};

export const normalizeWebsite = (raw) => {
  const value = String(raw || "").trim();
  if (!value) return { ok: true, url: "" };

  // Always upgrade http:// to https://: the database rules and CSP only accept
  // HTTPS links, and mixed content is insecure.
  const withProtocol = /^https?:\/\//i.test(value)
    ? value.replace(/^http:\/\//i, "https://")
    : `https://${value}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "https:") {
      return { ok: false };
    }

    const host = parsed.hostname.toLowerCase();
    if (!host.includes(".") || host.startsWith(".") || host.endsWith(".")) {
      return { ok: false };
    }

    const tld = host.split(".").pop();
    if (!/^[a-z]{2,24}$/.test(tld)) return { ok: false };

    return { ok: true, url: parsed.toString() };
  } catch (err) {
    return { ok: false };
  }
};

export const prettyWebsite = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch (err) {
    return "";
  }
};
