import { Box, Link, Stack, Typography } from "@mui/material";
import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Link as RouterLink } from "react-router-dom";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import EmbeddedImage, { resolveImageDisplay } from "./EmbeddedImage";
import ImageLightbox from "./ImageLightbox";
import ProfileHoverCard from "./ProfileHoverCard";
import { imageIdFromUrl } from "../api/images";
import { getPost } from "../api/posts";
import { getFollowCounts } from "../api/follows";
import { fetchProfile, pseudoToKey } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import { db } from "../firebase";
import { get, ref } from "firebase/database";
import {
  User as Person,
  Article,
  Globe as Public,
  Hash as HashIcon,
} from "@phosphor-icons/react";
import "../assets/styles/markdown.css";

const MENTION_REGEX = /(^|[\s([{])@([^\s@()[\]{}]+)/gm;
const HASHTAG_REGEX = /(^|[\s([{])#([a-zA-Z0-9_]{1,80})/gm;

const preprocessMentions = (content) =>
  (content || "").replace(
    MENTION_REGEX,
    (match, prefix, username) =>
      `${prefix}[@${username}](/@${username})`
  );

const preprocessHashtags = (content) =>
  (content || "").replace(
    HASHTAG_REGEX,
    (match, prefix, tag) => `${prefix}[#${tag}](/tag/${tag})`
  );

// A line containing only an image URL is auto-embedded as ![](url).
// Covers external image extensions AND internal /img/<id> links.
const preprocessImages = (content) =>
  (content || "").replace(
    /(^|\n)[ \t]*(https?:\/\/\S+\.(?:png|jpe?g|gif|webp|bmp|svg)(?:\?\S*)?|https?:\/\/\S+\/img\/[A-Za-z0-9_-]+|https?:\/\/firebasestorage\.googleapis\.com\/\S+)[ \t]*(?=\n|$)/gim,
    "$1![]($2)"
  );

// A bare http(s) URL becomes a markdown link so it can render as an
// embed card. URLs already inside [](...) or ![](...) are untouched
// because their preceding char is "(" which is not in the prefix class.
const preprocessLinks = (content) =>
  (content || "").replace(
    /(^|[\s>])((?:https?:\/\/)[^\s)\]]+)/g,
    "$1[$2]($2)"
  );

const preprocessContent = (content) =>
  preprocessLinks(preprocessImages(preprocessHashtags(preprocessMentions(content))));

const SAFE_HREF = /^(https?:|mailto:)/i;
const SAFE_IMG = /^https?:\/\//i;

// Ordered list of image URLs in a post, used by the lightbox to navigate
// between several images with arrows.
const extractGallery = (processed) => {
  const urls = [];
  const re = /!\[[^\]]*\]\(([^)\s]+)\)/g;
  let m;
  while ((m = re.exec(processed || ""))) urls.push(m[1]);
  return urls;
};

const MarkdownImage = ({ src, alt, gallery, postId }) => {
  const { t } = useI18n();
  const [viewerOpen, setViewerOpen] = useState(false);
  const urls = gallery && gallery.length ? gallery : [src];
  const viewerIndex = Math.max(0, urls.indexOf(src));

  // Internal images (glo-bal.vercel.app/img/<id>) are stored as base64 in
  // RTDB — render them through the loader component, not a plain <img>.
  if (src && imageIdFromUrl(src)) {
    return (
      <EmbeddedImage src={src} alt={alt} gallery={gallery} postId={postId} />
    );
  }
  if (!src || !SAFE_IMG.test(src)) return null;

  return (
    <>
      <Box
        component="button"
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setViewerOpen(true);
        }}
        aria-label={alt || t("media.viewImage")}
        sx={{
          display: "block",
          width: "fit-content",
          maxWidth: "100%",
          my: 1,
          p: 0,
          border: "none",
          background: "none",
          cursor: "zoom-in",
          "&:hover img": { opacity: 0.92 },
        }}
      >
        <Box
          component="img"
          src={src}
          alt={alt || ""}
          loading="lazy"
          sx={{
            display: "block",
            maxWidth: "100%",
            maxHeight: "min(480px, 60vh)",
            width: "auto",
            height: "auto",
            borderRadius: 2,
            cornerShape: "squircle",
          }}
        />
      </Box>
      <ImageLightbox
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        urls={urls}
        startIndex={viewerIndex}
        resolve={resolveImageDisplay}
      />
    </>
  );
};

// --- Link embeds -----------------------------------------------------------
// A bare URL (link text === href) renders as a rich card whose content
// depends on what the link points to: profile, post, internal page or
// external site.

const embedCardSx = {
  display: "flex",
  alignItems: "center",
  gap: 1.5,
  p: 1.5,
  width: "100%",
  border: "1px solid",
  borderColor: "divider",
  borderRadius: 2,
  cornerShape: "squircle",
  bgcolor: "action.hover",
  // Link-like text inside the embed cards: the site's blue.
  color: "primary.main",
  textDecoration: "none",
  textAlign: "left",
  cursor: "pointer",
  "&:hover": { borderColor: "primary.main", bgcolor: "action.selected" },
};

const EmbedShell = ({ to, href, external, children }) => {
  const boxSx = { display: "block", width: "100%", my: 1 };
  if (external) {
    return (
      <Box
        component="a"
        href={href}
        target="_blank"
        rel="nofollow ugc noopener noreferrer"
        sx={boxSx}
      >
        <Box sx={embedCardSx}>{children}</Box>
      </Box>
    );
  }
  return (
    <Box component={RouterLink} to={to} sx={boxSx} onClick={(e) => e.stopPropagation()}>
      <Box sx={embedCardSx}>{children}</Box>
    </Box>
  );
};

const SITE_NAME =
  (typeof document !== "undefined" &&
    document
      .querySelector('meta[property="og:site_name"]')
      ?.getAttribute("content")) ||
  "Global";

// Site icon for an external link (falls back to a globe).
const Favicon = ({ host }) => {
  const [failed, setFailed] = useState(false);
  if (!host || failed) return <Public size={16} />;
  return (
    <Box
      component="img"
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      sx={{ width: 16, height: 16, borderRadius: "3px", objectFit: "contain" }}
    />
  );
};

// "www.youtube.com" -> "youtube", "news.bbc.co.uk" -> "bbc"
const siteLabel = (host) => {
  const parts = String(host || "")
    .replace(/^www\./, "")
    .split(".")
    .filter(Boolean);
  if (parts.length <= 2) return parts[0] || host;
  const tld = parts[parts.length - 1];
  const sld = parts[parts.length - 2];
  const commonSecondLevel = ["co", "com", "org", "net", "gov", "ac", "edu"];
  if (tld.length === 2 && commonSecondLevel.includes(sld)) {
    return parts[parts.length - 3];
  }
  return sld;
};

// Main brand color per site, used for the link chip (text + light box).
const BRAND_COLORS = {
  "youtube.com": "#FF0000",
  "youtu.be": "#FF0000",
  "x.com": "#000000",
  "twitter.com": "#1DA1F2",
  "github.com": "#181717",
  "instagram.com": "#E1306C",
  "discord.com": "#5865F2",
  "discord.gg": "#5865F2",
  "tiktok.com": "#010101",
  "google.com": "#4285F4",
  "facebook.com": "#1877F2",
  "twitch.tv": "#9146FF",
  "reddit.com": "#FF4500",
  "spotify.com": "#1DB954",
  "netflix.com": "#E50914",
  "linkedin.com": "#0A66C2",
  "giphy.com": "#000000",
  "wikipedia.org": "#000000",
  "amazon.com": "#FF9900",
  "amazon.fr": "#FF9900",
};

const hashHue = (value) => {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
};

const brandColor = (host) => {
  const clean = String(host || "").replace(/^www\./, "");
  const known = Object.keys(BRAND_COLORS).find(
    (domain) => clean === domain || clean.endsWith("." + domain)
  );
  if (known) return BRAND_COLORS[known];
  // Unknown site: a stable, pleasant color derived from its name.
  return `hsl(${hashHue(clean)}, 65%, 40%)`;
};

const withAlpha = (color, alpha) => {
  if (color.startsWith("#")) {
    let hex = color.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (color.startsWith("hsl(")) {
    return color.replace("hsl(", "hsla(").replace(")", `, ${alpha})`);
  }
  return color;
};

// Compact inline link: [logo] Site name · page. The box is a light tint
// of the site's brand color, the text uses the brand color itself.
const LinkChip = ({ to, href, external, label, icon, color = "#1976d2" }) => {
  const chipSx = {
    display: "inline-flex",
    alignItems: "center",
    gap: 0.75,
    my: 0.25,
    px: 0.9,
    py: 0.25,
    borderRadius: 2,
    cornerShape: "squircle",
    color,
    backgroundColor: "transparent",
    fontWeight: 600,
    fontSize: "0.95em",
    lineHeight: 1.4,
    textDecoration: "none",
    verticalAlign: "middle",
    transition: "background-color .15s ease",
    "&:hover": {
      // Overrides the global `a:hover { text-decoration: underline !important }`
      textDecoration: "none !important",
      backgroundColor: withAlpha(color, 0.18),
    },
  };

  const content = (
    <>
      <Box
        component="span"
        sx={{
          display: "inline-flex",
          width: 16,
          height: 16,
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 0,
        }}
      >
        {icon}
      </Box>
      <Box
        component="span"
        className="chip-label"
        sx={{
          display: "inline-flex",
          alignItems: "center",
          lineHeight: 1.4,
          py: "1px",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </Box>
    </>
  );

  if (external) {
    return (
      <Box
        component="a"
        href={href}
        target="_blank"
        rel="nofollow ugc noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        sx={chipSx}
      >
        {content}
      </Box>
    );
  }

  return (
    <Box
      component={RouterLink}
      to={to}
      onClick={(e) => e.stopPropagation()}
      sx={chipSx}
    >
      {content}
    </Box>
  );
};

const EmbedIconBubble = ({ children, bg = "action.selected" }) => (
  <Box
    sx={{
      width: 44,
      height: 44,
      borderRadius: "50%",
      bgcolor: bg,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      color: "primary.main",
      overflow: "hidden",
    }}
  >
    {children}
  </Box>
);

const ProfileEmbedCard = ({ username, to }) => {
  const { t } = useI18n();
  const [profile, setProfile] = useState(undefined);
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const idSnap = await get(
          ref(db, "wouaffIds/" + pseudoToKey(username))
        );
        if (!idSnap.exists()) {
          if (!cancelled) setProfile(null);
          return;
        }
        const uid = idSnap.val();
        const [p, c] = await Promise.all([
          fetchProfile(uid),
          getFollowCounts(uid).catch(() => null),
        ]);
        if (!cancelled) {
          setProfile(p);
          setCounts(c);
        }
      } catch (e) {
        if (!cancelled) setProfile(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [username]);

  return (
    <EmbedShell to={to}>
      <EmbedIconBubble bg="transparent">
        <UserAvatar username={username} width={44} height={44} />
      </EmbedIconBubble>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>
          @{username}
          <CertifiedBadge username={username} uid={profile && profile._id} />
        </Typography>
        {profile && profile.bio ? (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              display: "-webkit-box",
              WebkitLineClamp: 1,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {profile.bio}
          </Typography>
        ) : (
          <Typography variant="caption" color="text.secondary" noWrap>
            {t("embed.globalProfile")}
          </Typography>
        )}
        {counts && (
          <Typography
            variant="caption"
            color="text.secondary"
            noWrap
            sx={{ display: "block" }}
          >
            {t("embed.followersCount", { count: counts.followers || 0 })} ·{" "}
            {t("embed.followingCount", { count: counts.following || 0 })}
          </Typography>
        )}
      </Box>
      <Box
        component="span"
        sx={{ color: "text.disabled", flexShrink: 0, display: "inline-flex" }}
      >
        <Person size={24} />
      </Box>
    </EmbedShell>
  );
};

const stripMarkdown = (text) =>
  (text || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const PostEmbedCard = ({ postId, to }) => {
  const { t } = useI18n();
  const [post, setPost] = useState(undefined);

  useEffect(() => {
    let cancelled = false;
    getPost(postId).then((p) => {
      if (!cancelled) setPost(p && !p.error ? p : null);
    });
    return () => {
      cancelled = true;
    };
  }, [postId]);

  if (post === undefined) {
    return (
      <EmbedShell to={to}>
        <EmbedIconBubble>
          <Article size={24} />
        </EmbedIconBubble>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" color="text.secondary">
            {t("embed.loadingPost")}
          </Typography>
        </Box>
      </EmbedShell>
    );
  }

  if (post === null) {
    return (
      <EmbedShell to={to}>
        <EmbedIconBubble>
          <Article size={24} />
        </EmbedIconBubble>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" color="text.secondary">
            {t("embed.postNotFound")}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            {to}
          </Typography>
        </Box>
      </EmbedShell>
    );
  }

  const username = post.poster && post.poster.username;
  const excerpt =
    post.title || stripMarkdown(post.content).slice(0, 140) || t("embed.postFallback");

  return (
    <EmbedShell to={to}>
      <EmbedIconBubble bg="transparent">
        <UserAvatar username={username} width={44} height={44} />
      </EmbedIconBubble>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>
          {username ? `@${username}` : t("embed.postFallback")}
          {username && <CertifiedBadge username={username} />}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {excerpt}
        </Typography>
        <Stack direction="row" spacing={1.5} sx={{ mt: 0.25, flexWrap: "wrap" }}>
          <Typography variant="caption" color="text.secondary">
            {t("embed.globalPost")}
          </Typography>
          {post.createdAt > 0 && (
            <Typography variant="caption" color="text.secondary">
              · {new Date(post.createdAt).toLocaleDateString()}
            </Typography>
          )}
          {post.poll && (
            <Typography variant="caption" color="text.secondary">
              · {t("embed.poll")}
            </Typography>
          )}
          {(post.likeCount > 0 || post.commentCount > 0) && (
            <>
              <Typography variant="caption" color="text.secondary">
                · {post.likeCount} {t("embed.likes")}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                · {post.commentCount} {t("embed.comments")}
              </Typography>
            </>
          )}
        </Stack>
      </Box>
      <Box
        component="span"
        sx={{ color: "text.disabled", flexShrink: 0, display: "inline-flex" }}
      >
        <Article size={24} />
      </Box>
    </EmbedShell>
  );
};

const INTERNAL_PAGE_LABELS = {
  "/": "nav.home",
  "/search": "nav.search",
  "/messages": "nav.messages",
  "/messenger": "nav.messages",
  "/colibri-plus": "embed.globalPlusBusiness",
  "/privacy": "footer.privacy",
  "/terms": "settings.legalTerms",
  "/cookies": "footer.cookies",
  "/legal": "footer.legal",
};

// --- Rich external link preview -------------------------------------------
// Tries to read the Open Graph tags of an external page in the browser.
// Most sites block CORS: on failure we keep the compact link chip.
const linkPreviewCache = new Map();

// Never let a post make the viewer's browser reach local/private hosts
// (localhost services, routers, LAN machines…).
const isPrivateHost = (hostname) => {
  const h = String(hostname || "").toLowerCase();
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (/^\[?::1\]?$/.test(h)) return true;
  if (/^\[?f[cd][0-9a-f]{2}:/i.test(h)) return true;
  if (/^\[?fe80:/i.test(h)) return true;
  return false;
};

const fetchLinkPreview = async (href) => {
  if (linkPreviewCache.has(href)) return linkPreviewCache.get(href);
  try {
    const parsed = new URL(href);
    if (
      !/^https?:$/.test(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      isPrivateHost(parsed.hostname)
    ) {
      linkPreviewCache.set(href, null);
      return null;
    }
  } catch (e) {
    linkPreviewCache.set(href, null);
    return null;
  }
  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), 6000)
    : null;
  const promise = (async () => {
    try {
      const res = await fetch(href, {
        mode: "cors",
        credentials: "omit",
        signal: controller ? controller.signal : undefined,
        headers: { Accept: "text/html" },
      });
      if (!res.ok) return null;
      const type = res.headers.get("content-type") || "";
      if (!/text\/html|application\/xhtml/i.test(type)) return null;
      const html = (await res.text()).slice(0, 300000);
      const doc = new DOMParser().parseFromString(html, "text/html");
      const meta = (name) => {
        const el =
          doc.querySelector(`meta[property="${name}"]`) ||
          doc.querySelector(`meta[name="${name}"]`);
        return el ? String(el.getAttribute("content") || "").trim() : "";
      };
      const abs = (value) => {
        if (!value) return "";
        try {
          const u = new URL(value, href);
          return /^https?:$/.test(u.protocol) ? u.href : "";
        } catch (e) {
          return "";
        }
      };
      const data = {
        title:
          meta("og:title") ||
          meta("twitter:title") ||
          String(doc.title || "").trim(),
        description:
          meta("og:description") ||
          meta("twitter:description") ||
          meta("description"),
        image: abs(meta("og:image") || meta("twitter:image")),
        siteName: meta("og:site_name"),
      };
      if (!data.title && !data.description && !data.image) return null;
      return data;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  })();
  linkPreviewCache.set(href, promise);
  const result = await promise;
  linkPreviewCache.set(href, result);
  return result;
};

const ExternalLinkPreview = ({ href, host }) => {
  const [preview, setPreview] = useState(null);
  const ref = useRef(null);
  const started = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const start = () => {
      if (started.current) return;
      started.current = true;
      fetchLinkPreview(href).then((data) => setPreview(data || false));
    };
    if (typeof IntersectionObserver === "undefined") {
      start();
      return undefined;
    }
    // Only fetch once the card is near the viewport.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          observer.disconnect();
          start();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [href]);

  return (
    <Box ref={ref} sx={{ width: "100%" }}>
      {preview ? (
        <Box
          component="a"
          href={href}
          target="_blank"
          rel="nofollow ugc noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          sx={{
            display: "block",
            my: 1,
            border: "1px solid",
            borderColor: "divider",
            borderRadius: "16px",
            cornerShape: "squircle",
            overflow: "hidden",
            bgcolor: "background.paper",
            color: "inherit",
            textDecoration: "none",
            transition: "border-color 0.15s ease",
            "&:hover": { borderColor: "primary.main" },
          }}
        >
          {preview.image && (
            <Box
              component="img"
              src={preview.image}
              alt=""
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              sx={{
                display: "block",
                width: "100%",
                maxHeight: 220,
                objectFit: "cover",
                bgcolor: "action.hover",
              }}
            />
          )}
          <Box sx={{ p: 1.25 }}>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{
                display: "block",
                textTransform: "uppercase",
                letterSpacing: 0.4,
                fontSize: 11,
              }}
            >
              {preview.siteName || host}
            </Typography>
            {preview.title && (
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: 800,
                  mt: 0.25,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {preview.title}
              </Typography>
            )}
            {preview.description && (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  mt: 0.25,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {preview.description}
              </Typography>
            )}
          </Box>
        </Box>
      ) : (
        <LinkChip
          href={href}
          external
          label={siteLabel(host)}
          icon={<Favicon host={host} />}
          color={brandColor(host)}
        />
      )}
    </Box>
  );
};

export const LinkEmbed = ({ href }) => {
  const { t } = useI18n();
  let url;
  try {
    url = new URL(href);
  } catch (e) {
    return null;
  }
  // Never turn a javascript:/data: URL into a clickable card.
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "");
  const isInternal =
    host === "glo-bal.vercel.app" ||
    host === "localhost" ||
    host === "127.0.0.1";
  const pathWithQuery = url.pathname + url.search;

  if (isInternal) {
    const userMatch = url.pathname.match(/^\/(?:users\/|@)([^/?#]+)/);
    if (userMatch) {
      const username = decodeURIComponent(userMatch[1]);
      return (
        <ProfileEmbedCard
          username={username}
          to={"/@" + username}
        />
      );
    }
    const postMatch = url.pathname.match(/^\/(?:posts|p)\/([^/?#]+)/);
    if (postMatch) {
      return <PostEmbedCard postId={postMatch[1]} to={"/p/" + postMatch[1]} />;
    }
    const tagMatch = url.pathname.match(/^\/tag\/([^/?#]+)/);
    if (tagMatch) {
      const tag = decodeURIComponent(tagMatch[1]);
      return (
        <LinkChip
          to={"/tag/" + encodeURIComponent(tag)}
          label={"#" + tag}
          icon={<HashIcon size={16} />}
          color="#1976d2"
        />
      );
    }
    const searchQuery =
      url.pathname === "/search" ? url.searchParams.get("q") : "";
    if (searchQuery) {
      return (
        <LinkChip
          to={pathWithQuery}
          label={`${SITE_NAME} · ${searchQuery}`}
          icon={<Public size={16} />}
        />
      );
    }
    const label = INTERNAL_PAGE_LABELS[url.pathname]
      ? t(INTERNAL_PAGE_LABELS[url.pathname])
      : t("embed.page");
    return (
      <LinkChip
        to={pathWithQuery}
        label={`${SITE_NAME} · ${label}`}
        icon={
          <Box
            component="img"
            src={process.env.PUBLIC_URL + "/assets/images/logo.png"}
            alt=""
            sx={{
              width: 16,
              height: 16,
              objectFit: "contain",
              borderRadius: "4px",
            }}
          />
        }
      />
    );
  }

  return <ExternalLinkPreview href={href} host={host} />;
};

const MarkdownLink = ({ href, children }) => {
  const [hoverAnchor, setHoverAnchor] = useState(null);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);

  useEffect(
    () => () => {
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
    },
    []
  );

  // The hover card only appears after the pointer has really rested on the
  // mention (~1 s), and stays open while moved onto the card itself.
  const scheduleOpen = (el) => {
    clearTimeout(closeTimer.current);
    clearTimeout(openTimer.current);
    openTimer.current = setTimeout(() => setHoverAnchor(el), 1000);
  };
  const cancelClose = () => clearTimeout(closeTimer.current);
  const scheduleClose = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHoverAnchor(null), 250);
  };

  const match = href && href.match(/^\/(?:users\/|@)(.+)$/);

  if (match) {
    const username = decodeURIComponent(match[1]);

    return (
      <Box
        component="span"
        onMouseEnter={(e) => scheduleOpen(e.currentTarget)}
        onMouseLeave={scheduleClose}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.25,
          verticalAlign: "text-bottom",
        }}
      >
        <Link
          component={RouterLink}
          to={"/@" + username}
          underline="hover"
          onClick={(e) => e.stopPropagation()}
          sx={{ fontWeight: 600 }}
        >
          {children}
        </Link>
        <ProfileHoverCard
          open={Boolean(hoverAnchor)}
          anchorEl={hoverAnchor}
          username={username}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        />
      </Box>
    );
  }

  const tagMatch = href && href.match(/^\/tag\/(.+)$/);
  if (tagMatch) {
    const tag = decodeURIComponent(tagMatch[1]);
    return (
      <Link
        component={RouterLink}
        to={"/tag/" + encodeURIComponent(tag)}
        underline="hover"
        onClick={(e) => e.stopPropagation()}
        sx={{ fontWeight: 600, color: "primary.main" }}
      >
        {children}
      </Link>
    );
  }

  // Internal link such as [test](/settings): clickable and blue too.
  if (href && href.startsWith("/") && !href.startsWith("//")) {
    return (
      <Link
        component={RouterLink}
        to={href}
        underline="hover"
        onClick={(e) => e.stopPropagation()}
        sx={{ fontWeight: 600, color: "primary.main", wordBreak: "break-word" }}
      >
        {children}
      </Link>
    );
  }

  if (!href || !SAFE_HREF.test(href)) {
    return <span>{children}</span>;
  }

  // Bare URL (the link text is the URL itself) -> rich embed card.
  const text = Array.isArray(children) ? children.join("") : children;
  if (
    typeof text === "string" &&
    text.trim() === href &&
    !/^mailto:/i.test(href)
  ) {
    return <LinkEmbed href={href} />;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="nofollow ugc noopener noreferrer"
      style={{ color: "#1976d2", wordBreak: "break-word" }}
    >
      {children}
    </a>
  );
};

// Images and bare-URL embeds render block-level elements (div), which are
// invalid inside a <p>. Detect those paragraphs and render them as a <div>.
const hasBlockEmbed = (node) =>
  !!node?.children?.some((child) => {
    if (child.tagName === "img") return true;
    if (child.tagName === "a") {
      const text = (child.children || [])
        .map((c) => c.value || "")
        .join("")
        .trim();
      return !!text && text === child.properties?.href;
    }
    return false;
  });

const MarkdownParagraph = ({ node, children }) =>
  hasBlockEmbed(node) ? <div>{children}</div> : <p>{children}</p>;

const Markdown = ({ content, postId }) => {
  const processed = preprocessContent(content);
  const gallery = extractGallery(processed);
  return (
    <Typography component="div">
      <ReactMarkdown
        className="markdown"
        skipHtml
        components={{
          p: MarkdownParagraph,
          a: MarkdownLink,
          img: (props) => (
            <MarkdownImage {...props} gallery={gallery} postId={postId} />
          ),
        }}
        children={processed}
      />
    </Typography>
  );
};

export default Markdown;
