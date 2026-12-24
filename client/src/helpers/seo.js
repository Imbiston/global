// SEO / GEO helpers: keep the document metadata in sync with the current
// route (title handled by PageTitleManager, description, canonical, Open
// Graph, Twitter card and robots directives).

export const SITE_URL = "https://glo-bal.vercel.app";
export const SITE_NAME = "Global";
const DEFAULT_IMAGE = SITE_URL + "/assets/images/logo.png";

// Pages that must never be indexed.
const PRIVATE_PREFIXES = [
  "/settings",
  "/messages",
  "/messenger",
  "/notifications",
  "/saved",
  "/moderation",
  "/setup",
  "/verify-email",
  "/login",
  "/signup",
  "/join/",
  "/i/",
];

export const isPrivatePath = (path) =>
  PRIVATE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(prefix + "/") || path.startsWith(prefix)
  );

const upsertMeta = (name, content, attribute = "name") => {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector(`meta[${attribute}="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attribute, name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
};

const upsertLink = (rel, href) => {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
};

// Called on every route change.
export const applySeo = (t, path, title) => {
  if (typeof document === "undefined") return;
  const cleanPath = (path || "/").split("?")[0].split("#")[0];
  const url = SITE_URL + (cleanPath === "/" ? "/" : cleanPath);
  const privatePage = isPrivatePath(cleanPath);
  const description = t("seo.description");
  const pageTitle = title ? `${title} · ${SITE_NAME}` : SITE_NAME;

  upsertMeta("description", description);
  upsertMeta(
    "robots",
    privatePage ? "noindex, nofollow" : "index, follow, max-image-preview:large"
  );
  upsertLink("canonical", url);

  upsertMeta("og:url", url, "property");
  upsertMeta("og:title", pageTitle, "property");
  upsertMeta("og:description", description, "property");
  upsertMeta("og:site_name", SITE_NAME, "property");
  upsertMeta("og:type", cleanPath.startsWith("/p/") ? "article" : "website", "property");
  upsertMeta("og:image", DEFAULT_IMAGE, "property");

  upsertMeta("twitter:card", "summary");
  upsertMeta("twitter:title", pageTitle);
  upsertMeta("twitter:description", description);
  upsertMeta("twitter:image", DEFAULT_IMAGE);
};
