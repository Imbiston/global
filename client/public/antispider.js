// Anti-scraper gate. Pure front-end checks can never be a real security
// boundary (the script itself is public), but they stop naive crawlers and
// headless browsers and send them to the real Wikipedia instead of this app.
(function () {
  var WIKI_URL = "https://www.wikipedia.org/";
  var TRAP_PATH = "/__bot_trap";

  function sendAway() {
    try {
      window.location.replace(WIKI_URL);
    } catch (e) {
      window.location.href = WIKI_URL;
    }
  }

  // Honeypot: compliant bots skip it via robots.txt; non-compliant ones follow
  // the hidden link and land here.
  if (String(location.pathname || "").indexOf(TRAP_PATH) !== -1) {
    sendAway();
    return;
  }

  // Never bounce visitors of our own domains to Wikipedia: this gate is only
  // a best-effort front-end check, and false positives were sending real
  // users (and image requests) away. Server-side rules stay the protection.
  var TRUSTED_HOSTS = [
    "globalsocial.xo.je",
    "glo-bal.vercel.app",
    "wouaff.firebaseapp.com",
    "localhost",
    "127.0.0.1",
  ];
  if (TRUSTED_HOSTS.indexOf(String(location.hostname || "")) !== -1) {
    return;
  }

  var ua = navigator.userAgent || "";

  // Allow known "good" crawlers (SEO / link previews) unless they are also
  // explicitly in the AI-training blocklist below.
  var GOOD_BOT =
    /googlebot|bingbot|twitterbot|facebookexternalhit|linkedinbot|whatsapp|telegrambot|discordbot|slackbot|slack-imgproxy|pinterest|redditbot|embedly|vkshare|skypeuripreview|iframely|applebot(?!-extended)/i;

  var BAD_BOT =
    /gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|anthropic-ai|perplexitybot|perplexity|ccbot|bytespider|ddgbot|applebot-extended|google-extended|amazonbot|meta-externalagent|cohere|youbot|webzio|imagesiftbot|ai2bot|diffbot|omgili|scrapy|playwright|puppeteer|selenium|headlesschrome|phantomjs|curl|wget|python-requests|python-urllib|node-fetch|undici|axios|okhttp|go-http-client|libwww-perl|openai|langchain|litellm/i;

  var GENERIC_BOT =
    /bot|crawler|crawl|spider|scraper|slurp|yandex|baidu|ahrefs|semrush/i;

  var score = 0;

  if (BAD_BOT.test(ua)) score += 10;
  if (GENERIC_BOT.test(ua) && !GOOD_BOT.test(ua)) score += 4;
  if (navigator.webdriver === true) score += 10;
  if (/headlesschrome/i.test(ua)) score += 6;

  if (
    window.__playwright__ ||
    window.__selenium__ ||
    typeof window.callPhantom === "function" ||
    window._phantom
  ) {
    score += 10;
  }

  if (!navigator.languages || navigator.languages.length === 0) score += 1;
  if (typeof navigator.plugins === "undefined" || navigator.plugins.length === 0) score += 1;
  if (/chrome/i.test(ua) && !window.chrome && !/edg|opr|brave/i.test(ua)) score += 1;
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 1) score += 1;
  if ("deviceMemory" in navigator && navigator.deviceMemory <= 0.5) score += 1;
  if (!navigator.userAgentData && /chrome/i.test(ua)) score += 1;

  // Headless browsers often expose a software WebGL renderer.
  try {
    var canvas = document.createElement("canvas");
    var gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (gl) {
      var ext = gl.getExtension("WEBGL_debug_renderer_info");
      var renderer = ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
      if (/swiftshader|llvmpipe|software|mesa offscreen/i.test(String(renderer || ""))) {
        score += 4;
      }
    }
  } catch (e) {}

  if (score >= 4) sendAway();
})();
