// Cloudflare Worker : vrai gate côté serveur/edge.
// - bots IA / scrapers / headless -> 302 vers le vrai site Wikipedia
// - honeypot /__bot_trap -> 302 aussi
// - humains et bons crawlers -> proxy vers l'origine Firebase Hosting
const ORIGIN = "https://glo-bal.vercel.app"; // à adapter si besoin
const WIKI_URL = "https://www.wikipedia.org/";

const GOOD_BOT =
  /googlebot|bingbot|twitterbot|facebookexternalhit|linkedinbot|whatsapp|telegrambot|discordbot|slackbot|slack-imgproxy|pinterest|redditbot|embedly|vkshare|skypeuripreview|iframely|applebot(?!-extended)/i;
const BAD_BOT =
  /gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|anthropic-ai|perplexitybot|perplexity|ccbot|bytespider|ddgbot|applebot-extended|google-extended|amazonbot|meta-externalagent|cohere|youbot|webzio|imagesiftbot|ai2bot|diffbot|omgili|scrapy|playwright|puppeteer|selenium|headlesschrome|phantomjs|curl|wget|python-requests|python-urllib|node-fetch|undici|axios|okhttp|go-http-client|libwww-perl|openai|langchain|litellm/i;
const GENERIC_BOT =
  /bot|crawler|crawl|spider|scraper|slurp|yandex|baidu|ahrefs|semrush/i;

const isBot = (ua) =>
  BAD_BOT.test(ua) || (GENERIC_BOT.test(ua) && !GOOD_BOT.test(ua));

// Domains never redirected to Wikipedia (whitelist), and static assets that
// must always be served (a redirected image breaks the page).
const TRUSTED_HOSTS = [
  "globalsocial.xo.je",
  "glo-bal.vercel.app",
  "wouaff.firebaseapp.com",
  "localhost",
  "127.0.0.1",
];
const STATIC_RE =
  /\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|css|js|mjs|map|json|txt|xml|webmanifest)$/i;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const ua = request.headers.get("user-agent") || "";

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const trustedHost = TRUSTED_HOSTS.includes(url.hostname);
    const isAsset = STATIC_RE.test(url.pathname);
    if (
      url.pathname.includes("/__bot_trap") ||
      (!trustedHost && !isAsset && isBot(ua))
    ) {
      return Response.redirect(WIKI_URL, 302);
    }

    const target = new URL(url.pathname + url.search, ORIGIN);
    const headers = new Headers(request.headers);
    headers.delete("host");

    const originRes = await fetch(target.toString(), {
      method: request.method,
      headers,
      redirect: "manual",
    });

    const outHeaders = new Headers(originRes.headers);
    outHeaders.set("X-Robots-Tag", "noai, noimageai");

    return new Response(originRes.body, {
      status: originRes.status,
      statusText: originRes.statusText,
      headers: outHeaders,
    });
  },
};
