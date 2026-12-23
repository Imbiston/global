// Serves an image stored in the Realtime Database as a real image URL:
// /api/image?id=<imageId> -> image/png|jpeg|webp.
// Used for Open Graph previews (a crawler needs an actual image URL).

const rateLimit = require("./_lib/rateLimit");
const { getJson, setCommonHeaders } = require("./_lib/site");

const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;
const MIME_RE = /^image\/(png|jpeg|jpg|webp|gif)$/i;

module.exports = async (req, res) => {
  setCommonHeaders(res);
  const limit = rateLimit(req, 240);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter || 60));
    res.status(429).send("Too many requests");
    return;
  }

  const { searchParams } = new URL(req.url, "http://localhost");
  const id = searchParams.get("id") || "";

  if (!ID_RE.test(id)) {
    res.status(400).send("Bad image id");
    return;
  }

  const entry = await getJson("postit/images/" + encodeURIComponent(id));
  if (!entry || !entry.data || !MIME_RE.test(entry.mime || "")) {
    res.status(404).send("Not found");
    return;
  }

  const buffer = Buffer.from(String(entry.data), "base64");
  res.setHeader("Content-Type", entry.mime);
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.status(200).send(buffer);
};
