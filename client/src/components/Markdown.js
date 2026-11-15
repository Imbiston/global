import { Box, Link, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Link as RouterLink } from "react-router-dom";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import EmbeddedImage from "./EmbeddedImage";
import { imageIdFromUrl } from "../api/images";
import { getPost } from "../api/posts";
import Person from "@mui/icons-material/Person";
import Article from "@mui/icons-material/Article";
import Public from "@mui/icons-material/Public";
import Explore from "@mui/icons-material/Explore";
import "./markdown.css";

const MENTION_REGEX = /(^|[\s([{])@([^\s@()[\]{}]+)/gm;

const preprocessMentions = (content) =>
  (content || "").replace(
    MENTION_REGEX,
    (match, prefix, username) =>
      `${prefix}[@${username}](/users/${username})`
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
  preprocessLinks(preprocessImages(preprocessMentions(content)));

const SAFE_HREF = /^(https?:|mailto:)/i;
const SAFE_IMG = /^https?:\/\//i;

const MarkdownImage = ({ src, alt }) => {
  // Internal images (wouaff.web.app/img/<id>) are stored as base64 in
  // RTDB — render them through the loader component, not a plain <img>.
  if (src && imageIdFromUrl(src)) {
    return <EmbeddedImage src={src} alt={alt} />;
  }
  if (!src || !SAFE_IMG.test(src)) return null;
  return (
    <img
      src={src}
      alt={alt || ""}
      loading="lazy"
      style={{
        display: "block",
        maxWidth: "100%",
        maxHeight: 500,
        borderRadius: 8,
        margin: "8px 0",
      }}
    />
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
  bgcolor: "action.hover",
  color: "inherit",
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
        rel="noreferrer"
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

const ProfileEmbedCard = ({ username, to }) => (
  <EmbedShell to={to}>
    <EmbedIconBubble bg="transparent">
      <UserAvatar username={username} width={44} height={44} />
    </EmbedIconBubble>
    <Box sx={{ minWidth: 0, flex: 1 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>
        @{username}
        <CertifiedBadge username={username} size={15} nudge={-4} />
      </Typography>
      <Typography variant="caption" color="text.secondary" noWrap>
        Colibri profile
      </Typography>
    </Box>
    <Person sx={{ color: "text.disabled", flexShrink: 0 }} />
  </EmbedShell>
);

const stripMarkdown = (text) =>
  (text || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const PostEmbedCard = ({ postId, to }) => {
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
          <Article />
        </EmbedIconBubble>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" color="text.secondary">
            Loading post…
          </Typography>
        </Box>
      </EmbedShell>
    );
  }

  if (post === null) {
    return (
      <EmbedShell to={to}>
        <EmbedIconBubble>
          <Article />
        </EmbedIconBubble>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" color="text.secondary">
            Post not found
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
    post.title || stripMarkdown(post.content).slice(0, 140) || "Post";

  return (
    <EmbedShell to={to}>
      <EmbedIconBubble bg="transparent">
        <UserAvatar username={username} width={44} height={44} />
      </EmbedIconBubble>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>
          {username ? `@${username}` : "Post"}
          {username && <CertifiedBadge username={username} size={15} nudge={-4} />}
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
        <Stack direction="row" spacing={1.5} sx={{ mt: 0.25 }}>
          <Typography variant="caption" color="text.secondary">
            Colibri post
          </Typography>
          {(post.likeCount > 0 || post.commentCount > 0) && (
            <>
              <Typography variant="caption" color="text.secondary">
                · {post.likeCount} likes
              </Typography>
              <Typography variant="caption" color="text.secondary">
                · {post.commentCount} comments
              </Typography>
            </>
          )}
        </Stack>
      </Box>
      <Article sx={{ color: "text.disabled", flexShrink: 0 }} />
    </EmbedShell>
  );
};

const INTERNAL_PAGE_LABELS = {
  "/": "Home",
  "/search": "Search",
  "/messenger": "Messages",
  "/colibri-plus": "Colibri Plus & Gold",
  "/privacy": "Privacy",
  "/terms": "Terms of Service",
  "/cookies": "Cookies",
};

export const LinkEmbed = ({ href }) => {
  let url;
  try {
    url = new URL(href);
  } catch (e) {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "");
  const isInternal =
    host === "wouaff.web.app" ||
    host === "localhost" ||
    host === "127.0.0.1";
  const pathWithQuery = url.pathname + url.search;

  if (isInternal) {
    const userMatch = url.pathname.match(/^\/users\/([^/?#]+)/);
    if (userMatch) {
      const username = decodeURIComponent(userMatch[1]);
      return (
        <ProfileEmbedCard
          username={username}
          to={"/users/" + username}
        />
      );
    }
    const postMatch = url.pathname.match(/^\/posts\/([^/?#]+)/);
    if (postMatch) {
      return <PostEmbedCard postId={postMatch[1]} to={pathWithQuery} />;
    }
    const label = INTERNAL_PAGE_LABELS[url.pathname] || "Colibri";
    return (
      <EmbedShell to={pathWithQuery}>
        <EmbedIconBubble>
          <Explore />
        </EmbedIconBubble>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>
            {label}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            wouaff.web.app
          </Typography>
        </Box>
      </EmbedShell>
    );
  }

  return (
    <EmbedShell href={href} external>
      <EmbedIconBubble>
        <Public />
      </EmbedIconBubble>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>
          {host}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap>
          Lien externe{url.pathname !== "/" ? ` — ${url.pathname.slice(0, 60)}` : ""}
        </Typography>
      </Box>
    </EmbedShell>
  );
};

const MarkdownLink = ({ href, children }) => {
  const match = href && href.match(/^\/users\/(.+)$/);

  if (match) {
    const username = decodeURIComponent(match[1]);

    return (
      <Box
        component="span"
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.5,
          verticalAlign: "text-bottom",
        }}
      >
        <UserAvatar
          component="span"
          width={18}
          height={18}
          username={username}
        />
        <Link
          component={RouterLink}
          to={"/users/" + username}
          underline="hover"
          onClick={(e) => e.stopPropagation()}
          sx={{ fontWeight: 600 }}
        >
          {children}
        </Link>
        <CertifiedBadge username={username} size={14} nudge={-2} />
      </Box>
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
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
};

const Markdown = ({ content }) => {
  return (
    <Typography component="div">
      <ReactMarkdown
        className="markdown"
        style={{ "&p": { margin: 0 } }}
        skipHtml
        components={{ a: MarkdownLink, img: MarkdownImage }}
        children={preprocessContent(content)}
      />
    </Typography>
  );
};

export default Markdown;
