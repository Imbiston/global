// Server-side honeypot redirect. Bots following the hidden /__bot_trap link
// are sent away with a real 302 instead of relying on client-side JS.
const WIKI_URL = "https://www.wikipedia.org/";

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.status(302).setHeader("Location", WIKI_URL);
  res.end();
};
