import {
  Box,
  CssBaseline,
  Divider,
  Link as MuiLink,
  Stack,
  Typography,
} from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import React, { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Moment from "react-moment";
import {
  ChatCircle as CommentIcon,
  Heart as LikeIcon,
  Repeat as RepostIcon,
  Eye as ViewIcon,
} from "@phosphor-icons/react";
import { buildTheme } from "../../theme";
import { getPost } from "../../api/posts";
import { useI18n } from "../../helpers/i18n";
import { postTitleFromContent } from "../../helpers/postText";
import Markdown from "../Markdown";
import UserAvatar from "../UserAvatar";
import CertifiedBadge from "../CertifiedBadge";
import Logo from "../Logo";
import Loading from "../Loading";

const formatCount = (n) => {
  const value = Number(n) || 0;
  return value >= 1000
    ? new Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value)
    : String(value);
};

const Stat = ({ icon, value, label }) => (
  <Stack
    direction="row"
    spacing={0.5}
    alignItems="center"
    title={`${Number(value) || 0} ${label}`}
    sx={{ color: "text.secondary" }}
  >
    {icon}
    <Typography variant="caption" sx={{ fontWeight: 600 }}>
      {formatCount(value)}
    </Typography>
  </Stack>
);

// Standalone, embeddable rendering of a single post.
// Used inside an iframe on third-party sites: no navigation, no cookie
// notice, and a theme forced by the `theme` query param
// (auto | light | dark).
const EmbedView = () => {
  const { t } = useI18n();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const themeParam = (searchParams.get("theme") || "auto").toLowerCase();

  const [systemDark, setSystemDark] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const mode =
    themeParam === "dark"
      ? "dark"
      : themeParam === "light"
      ? "light"
      : systemDark
      ? "dark"
      : "light";
  const theme = buildTheme(mode);

  const [post, setPost] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    getPost(id)
      .then((data) => {
        if (cancelled) return;
        if (data && data.error) setError(data.error);
        else setPost(data);
      })
      .catch(() => {
        if (!cancelled) setError(t("embed.loadError"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    // Never use an image/GIF/media markdown as the title.
    const title = post
      ? postTitleFromContent(post.content, "")
      : "";
    document.title = title ? title + " - Global" : "Global";
  }, [post]);

  // An embedded post must never show a scrollbar: the app's global CSS
  // forces one on <html>, so disable it while this page is mounted.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  const original = post && post.repostOf ? post.repostOf : post;
  const username = original && original.poster && original.poster.username;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          height: "100vh",
          minHeight: 0,
          overflow: "hidden",
          bgcolor: "background.default",
          color: "text.primary",
          display: "flex",
          flexDirection: "column",
          p: 2,
          boxSizing: "border-box",
          fontFamily: theme.typography.fontFamily,
        }}
      >
        {loading ? (
          <Loading minHeight={160} />
        ) : error || !original ? (
          <Stack
            alignItems="center"
            justifyContent="center"
            spacing={0.5}
            sx={{ flex: 1, textAlign: "center" }}
          >
            <Typography variant="subtitle1" fontWeight={700}>
              {t("embed.unavailable")}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {error || t("embed.maybeDeleted")}
            </Typography>
          </Stack>
        ) : (
          <>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
              <UserAvatar
                width={40}
                height={40}
                username={username}
              />
              <Stack spacing={0} sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontWeight: 700,
                      lineHeight: 1.2,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {username}
                  </Typography>
                  <CertifiedBadge
                    uid={original.poster && original.poster.userId}
                    username={username}
                    size={15}
                  />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  @{username}
                  {original.createdAt ? (
                    <>
                      {" "}
                      ·{" "}
                      <span title={new Date(original.createdAt).toLocaleString()}>
                        <Moment fromNow>{original.createdAt}</Moment>
                      </span>
                      {" · "}
                      <Moment format="D MMM YYYY">{original.createdAt}</Moment>
                    </>
                  ) : null}
                </Typography>
              </Stack>
            </Stack>

            <Box
              sx={{
                mt: 1.5,
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
                // Same link colour as the posts, whatever the markdown does.
                "& a": { color: "primary.main" },
              }}
            >
              <Markdown content={original.content || ""} />
            </Box>

            <Stack
              direction="row"
              spacing={2.5}
              alignItems="center"
              sx={{ mt: 1.5, flexWrap: "wrap" }}
              aria-label={t("embed.statsAria")}
            >
              <Stat
                icon={<LikeIcon size={16} />}
                value={original.likeCount}
                label={t("embed.likes")}
              />
              <Stat
                icon={<CommentIcon size={16} />}
                value={original.commentCount}
                label={t("embed.comments")}
              />
              <Stat
                icon={<RepostIcon size={16} />}
                value={original.repostCount}
                label={t("embed.reposts")}
              />
              {original.viewCount != null && (
                <Stat
                  icon={<ViewIcon size={16} />}
                  value={original.viewCount}
                  label={t("embed.views")}
                />
              )}
            </Stack>
          </>
        )}

        <Divider sx={{ mt: 2, mb: 1.25 }} />
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={1}
        >
          <MuiLink
            component={Link}
            to={"/p/" + id}
            target="_blank"
            rel="noopener noreferrer"
            underline="hover"
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 600 }}
          >
            {t("embed.viewOnGlobal")}
          </MuiLink>
          <Logo height={18} showText={false} />
        </Stack>
      </Box>
    </ThemeProvider>
  );
};

export default EmbedView;
