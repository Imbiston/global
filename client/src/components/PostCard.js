import {
  Alert,
  Button,
  Card,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  Snackbar,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useState } from "react";
import {
  Trash as DeleteOutline,
  PencilSimple as Edit,
  Flag,
  BookmarkSimple as BookmarkRounded,
  DotsThreeVertical as MoreVert,
  ShareNetwork,
  Code,
  CopySimple,
  Prohibit,
  BellSlash,
  PushPin,
  ClockCounterClockwise,
  ChatCircle,
  Heart,
  Translate,
  TrendUp,
  Sparkle,
  EyeSlash,
} from "@phosphor-icons/react";
import { useNavigate } from "react-router-dom";
import {
  deletePost,
  likePost,
  repostPost,
  reportPost,
  hasReportedPost,
  unrepostPost,
  trackPostView,
  unlikePost,
  updatePost,
  getEditHistory,
  quotePost,
  voteOnPoll,
} from "../api/posts";
import { setPinnedPost } from "../api/users";
import Moment from "react-moment";
import { get, ref } from "firebase/database";
import { auth, db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";
import {
  blockUser,
  isBlocked,
  isMuted,
  muteUser,
  unblockUser,
  unmuteUser,
} from "../helpers/blocks";
import { notifyUser } from "../api/notifications";
import { isPostSaved, toggleSaved } from "../api/saved";
import { useI18n } from "../helpers/i18n";
import CountUp from "./CountUp";
import ReportDialog, { formatReportReason } from "./ReportDialog";
import { detectLanguage, translateText } from "../api/translate";
import {
  getTopPostIds,
  getWeeklyHighlightId,
  isTrendingPost,
} from "../helpers/trends";
import {
  FEEDBACK_TYPES,
  setRecommendationFeedback,
} from "../engine/feedback";
import { resolveTranslationLangs } from "../helpers/translationPrefs";
import "../assets/styles/heart.css";

  import ContentDetails from "./ContentDetails";
import PostContentBox from "./PostContentBox";
import HorizontalStack from "./util/HorizontalStack";

import ContentUpdateEditor from "./ContentUpdateEditor";
import EmbeddedImage from "./EmbeddedImage";
import { imageIdFromUrl } from "../api/images";
import Markdown from "./Markdown";
import MsIcon from "./MsIcon";
import RepostedPost from "./RepostedPost";

import "../assets/styles/postCard.css";

const IMAGE_MD_RE = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

// Splits a post into its text and its images so the image can be shown
// on the right, at full size, instead of being cropped with the text.
const splitPostImages = (content = "") => {
  const images = [];
  let match;
  IMAGE_MD_RE.lastIndex = 0;
  while ((match = IMAGE_MD_RE.exec(content))) {
    images.push({ alt: match[1] || "", src: match[2] });
  }
  return { text: content.replace(IMAGE_MD_RE, "").trim(), images };
};

// Media markdown (images, GIFs…) and text-only content, used so the
// translator never receives an image/GIF/video URL.
const MEDIA_MD_RE = /!\[[^\]]*\]\([^)]*\)/g;
const mediaOf = (content = "") =>
  (String(content || "").match(MEDIA_MD_RE) || []).join("\n");
const textOf = (content = "") =>
  String(content || "").replace(MEDIA_MD_RE, " ").trim();

const LANG_NAMES = {
  en: "English",
  fr: "Français",
  es: "Español",
  de: "Deutsch",
  it: "Italiano",
  pt: "Português",
};

const PostCard = (props) => {
  const { preview, removePost, hideTrending = false } = props;
  let postData = props.post || {};
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const user = isLoggedIn();
  const { t, lang } = useI18n();

  const theme = useTheme();
  const iconColor = theme.palette.primary.main;

  const [editing, setEditing] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuPos, setMenuPos] = useState(null);
  const [embedOpen, setEmbedOpen] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [embedTheme, setEmbedTheme] = useState("auto");
  const [embedWidth, setEmbedWidth] = useState(550);
  const [embedHeight, setEmbedHeight] = useState(467);
  const [post, setPost] = useState(postData);

  // Some feeds (hashtag index, legacy posts) can deliver a raw post without a
  // hydrated `poster`. Never assume it exists while rendering.
  const poster = (post && post.poster) || postData.poster || {};
  const isAuthor = !!(
    user && user.username && poster.username && user.username === poster.username
  );

  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [liked, setLiked] = useState(!!post.liked);
  const [likePending, setLikePending] = useState(false);
  // Heart animation runs only on a like click, never on reload/re-render.
  const [heartAnim, setHeartAnim] = useState(false);
  // Post translation: one entry per requested language (see the settings).
  const [translations, setTranslations] = useState([]);
  const [activeLang, setActiveLang] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  // True when the post is one of the top 3 trends.
  const [trending, setTrending] = useState(false);
  // True when the post is the weekly highlight.
  const [weeklyHighlight, setWeeklyHighlight] = useState(false);
  // Hidden after a "not interested" feedback.
  const [hiddenByFeedback, setHiddenByFeedback] = useState(false);
  // Report dialog (categorized reason).
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);

  const runTranslation = async () => {
    // Media (images, GIFs, videos…) is never sent to the translator.
    const textOnly = textOf(post.content);
    if (translating || !textOnly) return;
    setTranslating(true);
    const results = [];
    for (const target of resolveTranslationLangs(lang)) {
      const result = await translateText(textOnly, target);
      if (result.text) results.push({ lang: target, ...result });
    }
    setTranslating(false);
    setTranslations(results);
    setActiveLang(results[0] ? results[0].lang : null);
  };

  // Posts written in another language than the interface are translated
  // automatically when they are displayed.
  useEffect(() => {
    const textOnly = textOf(post.content);
    if (!textOnly || post.repostOf) return;
    const detected = detectLanguage(textOnly);
    if (detected === "unknown") return;
    // Nothing to do if every requested language is already the post's.
    if (!resolveTranslationLangs(lang).some((target) => target !== detected)) {
      return;
    }
    runTranslation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post._id, lang]);

  // Is this post one of the top 3 trending posts (most engagement)?
  useEffect(() => {
    if (hideTrending) return undefined;
    let cancelled = false;
    getTopPostIds().then((ids) => {
      if (!cancelled) setTrending(isTrendingPost(post._id, ids));
    });
    return () => {
      cancelled = true;
    };
  }, [post._id, hideTrending]);

  // Is this post the weekly highlight (original / new trend)?
  useEffect(() => {
    if (hideTrending) return undefined;
    let cancelled = false;
    getWeeklyHighlightId().then((id) => {
      if (!cancelled) setWeeklyHighlight(!!id && id === post._id);
    });
    return () => {
      cancelled = true;
    };
  }, [post._id, hideTrending]);
  const [shared, setShared] = useState(false);
  const [reposted, setReposted] = useState(!!post.reposted);
  const [repostPending, setRepostPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportChecked, setReportChecked] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [saved, setSaved] = useState(false);
  const [blockedAuthor, setBlockedAuthor] = useState(false);
  const [mutedAuthor, setMutedAuthor] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteText, setQuoteText] = useState("");
  const [quoting, setQuoting] = useState(false);

  const authorUid = poster.userId || poster._id || post.posterId;

  // Translated content replaces the text; media stays untouched.
  const imageMarkdown = mediaOf(post.content);
  const activeTranslation =
    translations.find((item) => item.lang === activeLang) ||
    translations[0] ||
    null;
  const displayContent =
    activeTranslation && !showOriginal
      ? activeTranslation.text + (imageMarkdown ? "\n" + imageMarkdown : "")
      : post.content;

  useEffect(() => {
    let cancelled = false;
    if (!user || !authorUid || authorUid === user.userId) return undefined;
    Promise.all([isBlocked(authorUid), isMuted(authorUid)]).then(
      ([blocked, muted]) => {
        if (!cancelled) {
          setBlockedAuthor(blocked);
          setMutedAuthor(muted);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [authorUid, user && user.userId]);

  useEffect(() => {
    const menuOpen = Boolean(menuAnchor) || Boolean(menuPos);
    if (!menuOpen || reportChecked || reported || !user || isAuthor) return;
    let cancelled = false;
    hasReportedPost(post._id, user.userId).then((v) => {
      if (!cancelled) {
        setReportChecked(true);
        if (v) setReported(true);
      }
    }).catch(() => {
      if (!cancelled) setReportChecked(true);
    });
    return () => { cancelled = true; };
  }, [menuAnchor, menuPos, reportChecked, reported, user && user.userId, post._id, isAuthor]);

  const handleBlock = async () => {
    setMenuAnchor(null);
    setMenuPos(null);
    if (!authorUid) return;
    if (blockedAuthor) await unblockUser(authorUid);
    else await blockUser(authorUid);
    setBlockedAuthor(!blockedAuthor);
  };

  const handleMute = async () => {
    setMenuAnchor(null);
    setMenuPos(null);
    if (!authorUid) return;
    if (mutedAuthor) await unmuteUser(authorUid);
    else await muteUser(authorUid);
    setMutedAuthor(!mutedAuthor);
  };

  const loadPinnedState = () => {
    get(ref(db, `profils/${post.posterId}/pinnedPost`))
      .then((snap) => setPinned(snap.exists() && snap.val() === post._id))
      .catch(() => {});
  };

  const handleTogglePin = async () => {
    setMenuAnchor(null);
    setMenuPos(null);
    if (!user) return;
    const result = await setPinnedPost(user, pinned ? null : post._id);
    if (!result.error) {
      setPinned(!pinned);
      // The profile feed listens to this to reorder immediately.
      window.dispatchEvent(new Event("Global:pinned-changed"));
    }
  };

  const handleVote = async (optionId) => {
    if (!user) {
      navigate("/login");
      return;
    }
    const result = await voteOnPoll(post._id, optionId, user);
    if (!result.error) {
      setPost((prev) => ({
        ...prev,
        poll: {
          ...(prev.poll || {}),
          votes: {
            ...((prev.poll && prev.poll.votes) || {}),
            [user.userId]: optionId,
          },
        },
      }));
    }
  };

  // Explicit negative feedback: stored for the recommendation engine and the
  // post disappears right away.
  const handleNotInterested = async () => {
    setMenuAnchor(null);
    setMenuPos(null);
    if (user && user.userId) {
      await setRecommendationFeedback(
        user.userId,
        post._id,
        FEEDBACK_TYPES.NOT_INTERESTED
      );
    }
    if (removePost) removePost(post);
    else setHiddenByFeedback(true);
  };

  const handleQuote = async () => {
    if (!user || quoting) return;
    setQuoting(true);
    const result = await quotePost(post, user, quoteText);
    setQuoting(false);
    if (!result.error) {
      setQuoteOpen(false);
      setQuoteText("");
    }
  };

  const handleOpenHistory = async () => {
    setMenuAnchor(null);
    setMenuPos(null);
    setHistoryOpen(true);
    setHistoryLoading(true);
    const entries = await getEditHistory(post._id);
    setHistory(entries);
    setHistoryLoading(false);
  };

  useEffect(() => {
    const stopTracking = trackPostView(post._id, user, post.posterId);
    return stopTracking;
  }, [post._id]);

  // Saved state is stored in Firebase: load it on mount and keep every
  // occurrence of the same post in sync until it is unsaved.
  useEffect(() => {
    if (!user || !user.userId) return undefined;
    let cancelled = false;
    isPostSaved(user.userId, post._id).then((value) => {
      if (!cancelled) setSaved(value);
    });
    const onSaved = (e) => {
      if (e.detail && e.detail.postId === post._id) {
        setSaved(!!e.detail.saved);
      }
    };
    window.addEventListener("Global:saved-changed", onSaved);
    return () => {
      cancelled = true;
      window.removeEventListener("Global:saved-changed", onSaved);
    };
  }, [post._id, user && user.userId]);

  let maxHeight = null;
  if (preview === "primary") {
    maxHeight = 250;
  }

  const handleDeletePost = () => {
    setConfirmDelete(true);
  };

  const confirmDeletePost = async () => {
    setConfirmDelete(false);
    setLoading(true);
    await deletePost(post._id, isLoggedIn());
    setLoading(false);
    if (preview) {
      removePost(post);
    } else {
      navigate("/");
    }
  };

  const handleEditPost = () => {
    setEditing(!editing);
  };

  const handleToggleSaved = async () => {
    setMenuAnchor(null); setMenuPos(null);
    if (!user) {
      navigate("/login");
      return;
    }
    const next = !saved;
    const data = await toggleSaved(user.userId, post._id, next);
    if (data && !data.error) {
      setSaved(next);
      window.dispatchEvent(
        new CustomEvent("Global:saved-changed", {
          detail: { postId: post._id, saved: next },
        })
      );
    }
  };

  const handleReport = () => {
    setMenuAnchor(null);
    setMenuPos(null);
    if (!user) {
      navigate("/login");
      return;
    }
    setReportOpen(true);
  };

  const submitReport = async (reasonKey, details) => {
    if (!user || reportBusy) return;
    setReportBusy(true);
    const data = await reportPost(
      post,
      user,
      formatReportReason(reasonKey, details)
    );
    setReportBusy(false);
    setReportOpen(false);
    if (data && data.error === "already_reported") {
      setReported(true);
      setReportSent(true);
      return;
    }
    if (data && !data.error) {
      setReported(true);
      setReportSent(true);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const content = e.target.content.value;
    await updatePost(post._id, isLoggedIn(), { content });
    setPost({ ...post, content, edited: true });
    setEditing(false);
  };

  const handleShare = async (e) => {
    e.stopPropagation();
    const url = `${window.location.origin}/p/${post._id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch (err) {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  };

  // Repost is a toggle: click to repost (icon turns primary), click
  // again to remove your repost.
  const handleRepost = async (e) => {
    e.stopPropagation();
    if (!user || repostPending || isAuthor || preview === "secondary") return;

    const wasReposted = reposted;
    const delta = wasReposted ? -1 : 1;

    setRepostPending(true);
    setReposted(!wasReposted);
    setPost({
      ...post,
      repostCount: Math.max(0, (post.repostCount || 0) + delta),
    });

    const data = wasReposted
      ? await unrepostPost(post._id, user)
      : await repostPost(post, user);

    setRepostPending(false);

    if (!data || data.error) {
      setReposted(wasReposted);
      setPost({
        ...post,
        repostCount: Math.max(0, (post.repostCount || 0) - delta),
      });
    } else if (!wasReposted) {
      notifyUser(post.posterId, {
        type: "repost",
        postId: post._id,
        excerpt: post.content,
      });
    }
  };

  const handleLike = async (newLiked) => {
    if (likePending || newLiked === liked || !user) return;

    const previousLiked = liked;
    const previousCount = likeCount;

    setLikePending(true);
    setLiked(newLiked);
    setLikeCount(
      newLiked ? previousCount + 1 : Math.max(0, previousCount - 1)
    );

    const uid = auth.currentUser?.uid;
    const data = newLiked
      ? await likePost(post._id, uid)
      : await unlikePost(post._id, uid);

    setLikePending(false);

    if (data && data.error) {
      setLiked(previousLiked);
      setLikeCount(previousCount);
      setPost({ ...post, liked: previousLiked });
      console.error(data.error);
    } else {
      setPost({ ...post, liked: newLiked });
      if (newLiked) {
        notifyUser(post.posterId, {
          type: "like",
          postId: post._id,
          excerpt: post.content,
        });
      }
    }
  };

  // Translation notice, shown in the post header right after the date.
  const translationNotice = activeTranslation ? (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 0.5,
        minWidth: 0,
      }}
    >
      <Translate size={12} color="#757575" style={{ flexShrink: 0 }} />
      <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
        {t("post.translatedInto", {
          lang: LANG_NAMES[activeTranslation.lang] || activeTranslation.lang,
        })}
      </Typography>
      {translations.length > 1 &&
        translations.map((item) => (
          <Box
            key={item.lang}
            component="button"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveLang(item.lang);
            }}
            sx={{
              border: 0,
              p: 0,
              bgcolor: "transparent",
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: 11,
              fontWeight: item.lang === activeTranslation.lang ? 800 : 600,
              color:
                item.lang === activeTranslation.lang
                  ? "primary.main"
                  : "text.secondary",
            }}
          >
            {item.lang.toUpperCase()}
          </Box>
        ))}
      <Box
        component="button"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowOriginal((v) => !v);
        }}
        sx={{
          border: 0,
          p: 0,
          bgcolor: "transparent",
          cursor: "pointer",
          fontFamily: "inherit",
          fontSize: 11,
          fontWeight: 700,
          color: "primary.main",
        }}
      >
        {showOriginal ? t("post.showTranslation") : t("post.showOriginal")}
      </Box>
    </Box>
  ) : null;

  if (hiddenByFeedback) return null;

  return (
    <>
    <Card
      sx={{
        padding: 0,
        borderLeft: "none",
        borderRight: "none",
        borderRadius: 0,
        // One consistent separator above every post.
        borderTop: 1,
        borderBottom: 0,
        borderColor: "divider",
        bgcolor: "background.default",
      }}
      className="post-card"
      onContextMenu={(e) => {
        if (preview === "secondary" || editing) return;
        const tag = e.target?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || e.target?.isContentEditable) return;
        e.preventDefault();
        setMenuAnchor(null); setMenuPos(null);
        setMenuPos({ top: e.clientY, left: e.clientX });
        if (user) {
          isPostSaved(user.userId, post._id).then(setSaved);
        }
      }}
    >
      <Box className={preview}>
        {props.isPinned && (
          <Box
            sx={{
              px: 2,
              pt: 1,
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              color: "text.secondary",
            }}
          >
            <PushPin size={14} weight="fill" />
            <Typography variant="caption" sx={{ fontWeight: 700 }}>
              {t("postCard.pinned")}
            </Typography>
          </Box>
        )}
        <PostContentBox clickable={preview} post={post} editing={editing}>
            {(weeklyHighlight || (trending && !hideTrending)) && (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1,
                  mb: -0.5,
                  pl: "54px",
                }}
              >
                {weeklyHighlight ? (
                  <Box
                    component="span"
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.4,
                      py: 0.35,
                      color: "text.primary",
                      fontSize: 11,
                      fontWeight: 800,
                      lineHeight: 1.4,
                    }}
                  >
                    <Sparkle size={12} weight="fill" />
                    {t("post.weeklyHighlight")}
                  </Box>
                ) : trending && !hideTrending && (
                  <Box
                    component="span"
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.4,
                      py: 0.35,
                      color: "text.primary",
                      fontSize: 11,
                      fontWeight: 800,
                      lineHeight: 1.4,
                    }}
                  >
                    <TrendUp size={12} weight="bold" />
                    {t("post.trendingTop3")}
                  </Box>
                )}
              </Box>
            )}
            <HorizontalStack justifyContent="space-between" sx={{ minWidth: 0 }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <ContentDetails
                  username={poster.username}
                  userId={poster.userId || poster._id}
                  createdAt={post.createdAt}
                  edited={post.edited}
                  preview={preview === "secondary"}
                  inlineHandle={!!preview}
                />
              </Box>
              <Box
                sx={{
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                }}
              >
                {preview !== "secondary" && (
                  <>
                    <IconButton
                      size="small"
                      className="header-post-menu"
                      disabled={loading}
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuPos(null);
                        setMenuAnchor(e.currentTarget);
                        if (user) {
                          isPostSaved(user.userId, post._id).then(setSaved);
                          loadPinnedState();
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setMenuAnchor(null);
                        setMenuPos({ top: e.clientY, left: e.clientX });
                        if (user) {
                          isPostSaved(user.userId, post._id).then(setSaved);
                          loadPinnedState();
                        }
                      }}
                      aria-label={t("postCard.postOptions")}
                      aria-haspopup="menu"
                    >
                      <MoreVert size={18} />
                    </IconButton>
                    <Menu
                      anchorEl={menuAnchor}
                      anchorReference={menuPos ? "anchorPosition" : "anchorEl"}
                      anchorPosition={menuPos || undefined}
                      open={Boolean(menuAnchor) || Boolean(menuPos)}
                      onClose={() => { setMenuAnchor(null); setMenuPos(null); }}
                      onClick={(e) => {
                        e.stopPropagation();
                        // The menu always closes after an action.
                        setMenuAnchor(null);
                        setMenuPos(null);
                      }}
                    >
                      {/* 1. Edit (author / moderation) */}
                      {(isAuthor || (user && user.isAdmin)) && (
                        <MenuItem
                          onClick={() => {
                            setMenuAnchor(null); setMenuPos(null);
                            handleEditPost();
                          }}
                        >
                          <ListItemIcon>
                            <Edit size={20} />
                          </ListItemIcon>
                          {editing
                            ? t("postCard.cancelEdit")
                            : t("postCard.editPost")}
                        </MenuItem>
                      )}

                      {/* 2. Save */}
                      {user && (
                        <MenuItem
                          onClick={handleToggleSaved}
                          role="menuitemcheckbox"
                          aria-checked={saved}
                        >
                          <ListItemIcon>
                            <BookmarkRounded size={20} />
                          </ListItemIcon>
                          {saved
                            ? t("postCard.removeFromSaved")
                            : t("postCard.savePost")}
                        </MenuItem>
                      )}

                      {/* 3. Pin (author only) */}
                      {isAuthor && (
                        <MenuItem onClick={handleTogglePin}>
                          <ListItemIcon>
                            <PushPin size={20} />
                          </ListItemIcon>
                          {pinned
                            ? t("postCard.unpinFromProfile")
                            : t("postCard.pinToProfile")}
                        </MenuItem>
                      )}

                      <Divider sx={{ my: 0.5 }} />

                      {/* 5-7. Quote / share / embed */}
                      {user && (
                        <MenuItem
                          onClick={() => {
                            setMenuAnchor(null);
                            setMenuPos(null);
                            setQuoteText("");
                            setQuoteOpen(true);
                          }}
                        >
                          <ListItemIcon>
                            <ChatCircle size={20} />
                          </ListItemIcon>
                          {t("postCard.quotePost")}
                        </MenuItem>
                      )}
                      <MenuItem
                        onClick={async () => {
                          setMenuAnchor(null); setMenuPos(null);
                          const url = `${window.location.origin}/p/${post._id}`;
                          if (navigator.share) {
                            try {
                              await navigator.share({
                                title: t("postCard.shareTitle"),
                                text: t("postCard.shareText"),
                                url,
                              });
                              return;
                            } catch (e) {
                              // user cancelled the share sheet
                            }
                          } else {
                            try { await navigator.clipboard.writeText(url); } catch {}
                          }
                        }}
                      >
                        <ListItemIcon>
                          <ShareNetwork size={20} />
                        </ListItemIcon>
                        {t("postCard.share")}
                      </MenuItem>
                      <MenuItem
                        onClick={() => {
                          setMenuAnchor(null); setMenuPos(null);
                          setEmbedOpen(true);
                        }}
                      >
                        <ListItemIcon>
                          <Code size={20} />
                        </ListItemIcon>
                        {t("postCard.embedPost")}
                      </MenuItem>

                      <Divider sx={{ my: 0.5 }} />

                      {/* 9. Translate */}
                      {post.content && !post.repostOf && (
                        <MenuItem
                          disabled={translating}
                          onClick={() => {
                            setMenuAnchor(null); setMenuPos(null);
                            if (translations.length) setShowOriginal((v) => !v);
                            else runTranslation();
                          }}
                        >
                          <ListItemIcon>
                            <Translate size={20} />
                          </ListItemIcon>
                          {translations.length
                            ? showOriginal
                              ? t("post.showTranslation")
                              : t("post.showOriginal")
                            : t("post.translate")}
                        </MenuItem>
                      )}

                      {/* 10. History: only if the post was really edited */}
                      {post.edited && (
                        <MenuItem onClick={handleOpenHistory}>
                          <ListItemIcon>
                            <ClockCounterClockwise size={20} />
                          </ListItemIcon>
                          {t("postCard.viewEditHistory")}
                        </MenuItem>
                      )}

                      {/* 11. Not interested (other users) */}
                      {user && authorUid !== user.userId && (
                        <MenuItem onClick={handleNotInterested}>
                          <ListItemIcon>
                            <EyeSlash size={20} />
                          </ListItemIcon>
                          {t("postCard.notInterested")}
                        </MenuItem>
                      )}

                      {/* Existing safety actions, kept */}
                      {user && authorUid && authorUid !== user.userId && (
                        <MenuItem onClick={handleBlock}>
                          <ListItemIcon>
                            <Prohibit size={20} />
                          </ListItemIcon>
                          {blockedAuthor
                            ? t("postCard.unblockUser", {
                                username: poster.username || "user",
                              })
                            : t("postCard.blockUser", {
                                username: poster.username || "user",
                              })}
                        </MenuItem>
                      )}
                      {user && authorUid && authorUid !== user.userId && (
                        <MenuItem onClick={handleMute}>
                          <ListItemIcon>
                            <BellSlash size={20} />
                          </ListItemIcon>
                          {mutedAuthor
                            ? t("postCard.unmuteUser", {
                                username: poster.username || "user",
                              })
                            : t("postCard.muteUser", {
                                username: poster.username || "user",
                              })}
                        </MenuItem>
                      )}
                      {!(isAuthor || (user && user.isAdmin)) && (
                        <MenuItem onClick={handleReport} disabled={reported}>
                          <ListItemIcon>
                            <Flag size={20} />
                          </ListItemIcon>
                          {reported
                            ? t("postCard.reportSent")
                            : t("postCard.reportPost")}
                        </MenuItem>
                      )}

                      {/* 13. Delete (author / moderation) */}
                      {(isAuthor || (user && user.isAdmin)) && (
                        <>
                          <Divider sx={{ my: 0.5 }} />
                          <MenuItem
                            onClick={() => {
                              setMenuAnchor(null); setMenuPos(null);
                              handleDeletePost();
                            }}
                            sx={{ color: "error.main" }}
                          >
                            <ListItemIcon>
                              <DeleteOutline size={20} color="#d32f2f" />
                            </ListItemIcon>
                            {t("postCard.deletePost")}
                          </MenuItem>
                        </>
                      )}
                    </Menu>
                    <ReportDialog
                      open={reportOpen}
                      target={`@${poster.username || "user"}`}
                      onClose={() => setReportOpen(false)}
                      onConfirm={submitReport}
                      busy={reportBusy}
                    />
                  </>
                )}
              </Box>
            </HorizontalStack>

            {post.repostOf ? (
              <>
                {post.content && (
                  <Box
                    className="content"
                    sx={{
                      mt: 1,
                      pl: preview ? "54px" : 0,
                      "& .markdown": { fontSize: 17 },
                    }}
                  >
                    <Markdown content={post.content} />
                  </Box>
                )}
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    display: "block",
                    pl: preview ? "54px" : 0,
                    mt: preview ? "-16px" : 0,
                  }}
                >
                  {post.repostOf.quote
                    ? t("postCard.quoted")
                    : t("postCard.reposted")}
                </Typography>
                <RepostedPost repostOf={post.repostOf} />
              </>
            ) : (
              <>
                {editing ? (
                  <ContentUpdateEditor
                    handleSubmit={handleSubmit}
                    originalContent={post.content}
                    markdown
                  />
                ) : (
                  (() => {
                    const { text, images } = splitPostImages(displayContent);

                    if (images.length === 0) {
                      return (
                        <Box
                          maxHeight={maxHeight}
                          overflow="hidden"
                          className="content"
                          sx={{
                            mt: preview ? "-16px" : 1,
                            pl: preview ? "54px" : 0,
                            "& .markdown": { fontSize: 17 },
                          }}
                        >
                          <Markdown content={displayContent} postId={post._id} />
                        </Box>
                      );
                    }

                    const gallery = images
                      .filter((img) => imageIdFromUrl(img.src))
                      .map((img) => img.src);

                    return (
                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 1,
                          mt: 1,
                        }}
                      >
                        {text && (
                          <Box
                            className="content"
                            sx={{
                              minWidth: 0,
                              maxHeight,
                              overflow: "hidden",
                              pl: preview ? "54px" : 0,
                              "& .markdown": { fontSize: 17 },
                            }}
                          >
                            <Markdown content={text} />
                          </Box>
                        )}
                        {/* Images go under the text and take the full width. */}
                        <Box
                          sx={{
                            width: "100%",
                            pl: !text && preview ? "54px" : 0,
                            mt: !text && preview ? "-16px" : 0,
                            display: "flex",
                            flexDirection: "column",
                            gap: 1,
                          }}
                        >
                          {images.slice(0, 3).map((img, i) =>
                            imageIdFromUrl(img.src) ? (
                              <EmbeddedImage
                                key={i}
                                src={img.src}
                                alt={img.alt}
                                gallery={gallery}
                              />
                            ) : (
                              <Box
                                key={i}
                                component="img"
                                src={img.src}
                                alt={img.alt}
                                loading="lazy"
                                onClick={(e) => e.stopPropagation()}
                                sx={{
                                  width: "100%",
                                  height: "auto",
                                  objectFit: "contain",
                                  borderRadius: 2,
                                  cornerShape: "squircle",
                                  bgcolor: "action.hover",
                                }}
                              />
                            )
                          )}
                        </Box>
                      </Box>
                    );
                  })()
                )}
              </>
            )}

            {translationNotice && (
              <Box sx={{ mt: 0.75, pl: preview ? "54px" : 0 }}>
                {translationNotice}
              </Box>
            )}

            {post.poll && post.poll.options && (
              <Box sx={{ mt: 1.5, pl: preview ? "54px" : 0 }}>
                {Object.entries(post.poll.options).map(([optionId, label]) => {
                  const votes = (post.poll && post.poll.votes) || {};
                  const total = Object.keys(votes).length;
                  const count = Object.values(votes).filter(
                    (value) => value === optionId
                  ).length;
                  const percent = total
                    ? Math.round((count / total) * 100)
                    : 0;
                  const mine = user && votes[user.userId] === optionId;
                  return (
                    <Button
                      key={optionId}
                      fullWidth
                      variant="outlined"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleVote(optionId);
                      }}
                      sx={{
                        mb: 1,
                        justifyContent: "space-between",
                        textTransform: "none",
                        position: "relative",
                        overflow: "hidden",
                        color: mine ? "#fff" : "text.primary",
                        borderColor: "divider",
                      }}
                    >
                      <Box
                        sx={{
                          position: "absolute",
                          inset: 0,
                          width: percent + "%",
                          bgcolor: mine ? "primary.main" : "action.hover",
                          opacity: mine ? 1 : 0.7,
                          transition: "width 0.3s ease",
                        }}
                      />
                      <Box
                        sx={{
                          position: "relative",
                          zIndex: 1,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {label}
                      </Box>
                      <Box sx={{ position: "relative", zIndex: 1 }}>
                        {percent}%
                      </Box>
                    </Button>
                  );
                })}
                <Typography variant="caption" color="text.secondary">
                  {t("postCard.votes", {
                    count: Object.keys((post.poll && post.poll.votes) || {})
                      .length,
                  })}
                </Typography>
              </Box>
            )}

            <HorizontalStack
              className="post-actions"
              sx={{ mt: 2, flexWrap: "wrap", rowGap: 0.5 }}
              spacing={0}
            >
              <HorizontalStack
                spacing={0.5}
                onClick={(e) => {
                  e.stopPropagation();
                  if (likePending) return;
                  if (user) {
                    if (!liked) {
                      setHeartAnim(true);
                      setTimeout(() => setHeartAnim(false), 1000);
                    }
                    handleLike(!liked);
                  } else navigate("/login");
                }}
                role="button"
                tabIndex={0}
                aria-label={liked ? t("postCard.unlike") : t("postCard.like")}
                aria-pressed={liked}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    if (likePending) return;
                    if (user) {
                      if (!liked) {
                        setHeartAnim(true);
                        setTimeout(() => setHeartAnim(false), 1000);
                      }
                      handleLike(!liked);
                    } else navigate("/login");
                  }
                }}
                sx={{
                  cursor: "pointer",
                  flex: 1,
                  justifyContent: "center",
                  minWidth: 56,
                }}
              >
                <Box
                  className={
                    "heart-container" + (heartAnim ? " is-animating" : "")
                  }
                  title={t("postCard.like")}
                  sx={{ color: liked ? "#d32f2f" : "text.secondary" }}
                >
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={!!liked}
                    readOnly
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                  <Box className="svg-container">
                    {/* Same heart as before, gray until liked. */}
                    <Heart
                      size={24}
                      weight={liked ? "fill" : "regular"}
                      color="currentColor"
                      style={{ display: liked ? "none" : "block" }}
                    />
                    <svg
                      viewBox="0 0 24 24"
                      className="svg-filled"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path d="M17.5,1.917a6.4,6.4,0,0,0-5.5,3.3,6.4,6.4,0,0,0-5.5-3.3A6.8,6.8,0,0,0,0,8.967c0,4.547,4.786,9.513,8.8,12.88a4.974,4.974,0,0,0,6.4,0C19.214,18.48,24,13.514,24,8.967A6.8,6.8,0,0,0,17.5,1.917Z" />
                    </svg>
                    <svg
                      className="svg-celebrate"
                      width="100"
                      height="100"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <polygon points="10,10 20,20" />
                      <polygon points="10,50 20,50" />
                      <polygon points="20,80 30,70" />
                      <polygon points="90,10 80,20" />
                      <polygon points="90,50 80,50" />
                      <polygon points="80,80 70,70" />
                    </svg>
                  </Box>
                </Box>
                <Typography
                  variant="subtitle2"
                  color={liked ? "#d32f2f" : "text.secondary"}
                  sx={{ fontWeight: "bold" }}
                >
                  <CountUp value={likeCount} />
                </Typography>
              </HorizontalStack>
              <HorizontalStack
                className="press-grow"
                spacing={0.5}
                sx={{ flex: 1, justifyContent: "center", minWidth: 56 }}
              >
                <MsIcon name="comment" />
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  sx={{ fontWeight: "bold" }}
                >
                  <CountUp value={post.commentCount} />
                </Typography>
              </HorizontalStack>
              <HorizontalStack
                className="press-grow"
                spacing={0.5}
                sx={{ flex: 1, justifyContent: "center", minWidth: 56 }}
              >
                <MsIcon name="visibility" />
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  sx={{ fontWeight: "bold" }}
                >
                  <CountUp value={post.viewCount} />
                </Typography>
              </HorizontalStack>
              <HorizontalStack
                className="press-grow"
                spacing={0.5}
                onClick={
                  user && !isAuthor && preview !== "secondary"
                    ? handleRepost
                    : undefined
                }
                role={
                  user && !isAuthor && preview !== "secondary"
                    ? "button"
                    : undefined
                }
                tabIndex={
                  user && !isAuthor && preview !== "secondary" ? 0 : undefined
                }
                aria-label={
                  reposted ? t("postCard.removeRepost") : t("postCard.repost")
                }
                onKeyDown={
                  user && !isAuthor && preview !== "secondary"
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleRepost(e);
                        }
                      }
                    : undefined
                }
                sx={{
                  cursor:
                    user && !isAuthor && preview !== "secondary"
                      ? "pointer"
                      : "default",
                  flex: 1,
                  justifyContent: "center",
                  minWidth: 56,
                }}
              >
                {reposted ? (
                  <MsIcon
                    name="repeat"
                    color="#2e7d32"
                  />
                ) : (
                  <MsIcon name="repeat" />
                )}
                <Typography
                  variant="subtitle2"
                  color={reposted ? "#2e7d32" : "text.secondary"}
                  sx={{ fontWeight: "bold" }}
                >
                  <CountUp value={post.repostCount || 0} />
                </Typography>
              </HorizontalStack>
              <HorizontalStack
                className="press-grow"
                spacing={0.5}
                onClick={handleShare}
                role="button"
                tabIndex={0}
                aria-label={t("postCard.sharePost")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleShare(e);
                  }
                }}
                sx={{
                  cursor: "pointer",
                  flex: 1,
                  justifyContent: "center",
                  minWidth: 56,
                }}
                title={t("postCard.share")}
              >
                {shared ? (
                  <MsIcon name="check_circle" color="#2e7d32" />
                ) : (
                  <MsIcon name="share" />
                )}
              </HorizontalStack>
              <HorizontalStack
                className="press-grow"
                spacing={0.5}
                role="button"
                tabIndex={0}
                aria-label={
                  saved
                    ? t("postCard.removeFromSaved")
                    : t("postCard.savePost")
                }
                aria-pressed={saved}
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleSaved();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    handleToggleSaved();
                  }
                }}
                sx={{
                  cursor: "pointer",
                  flex: 1,
                  justifyContent: "center",
                  minWidth: 56,
                }}
              >
                <MsIcon
                  name="bookmark"
                  fill={saved}
                  color={saved ? "#f5c518" : undefined}
                />
              </HorizontalStack>
              <HorizontalStack
                className="press-grow"
                spacing={0.5}
                role="button"
                tabIndex={0}
                aria-label={t("postCard.postOptions")}
                aria-haspopup="menu"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuAnchor(e.currentTarget);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    setMenuAnchor(e.currentTarget);
                  }
                }}
                sx={{
                  cursor: "pointer",
                  flex: 1,
                  justifyContent: "center",
                  minWidth: 56,
                }}
              >
                <MsIcon name="more_vert" />
              </HorizontalStack>
            </HorizontalStack>
          </PostContentBox>
      </Box>
    </Card>
    <Dialog
      open={confirmDelete}
      onClose={() => setConfirmDelete(false)}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>{t("postCard.deleteTitle")}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary">
          {t("postCard.deleteConfirm")}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setConfirmDelete(false)}>
          {t("postCard.cancel")}
        </Button>
        <Button color="error" variant="contained" onClick={confirmDeletePost}>
          {t("postCard.delete")}
        </Button>
      </DialogActions>
    </Dialog>
    <Dialog
      open={embedOpen}
      onClose={() => { setEmbedOpen(false); setCopiedEmbed(false); }}
      maxWidth="sm"
      fullWidth
      onClick={(e) => e.stopPropagation()}
    >
      <DialogTitle>{t("postCard.embedPost")}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t("postCard.embedHelp")}
        </Typography>

        <ToggleButtonGroup
          size="small"
          exclusive
          value={embedTheme}
          onChange={(e, v) => v && setEmbedTheme(v)}
          sx={{ mb: 2 }}
          aria-label={t("postCard.embedTheme")}
        >
          <ToggleButton value="auto">{t("postCard.themeAuto")}</ToggleButton>
          <ToggleButton value="light">{t("postCard.themeLight")}</ToggleButton>
          <ToggleButton value="dark">{t("postCard.themeDark")}</ToggleButton>
        </ToggleButtonGroup>

        <Box sx={{ display: "flex", gap: 1.5, mb: 2 }}>
          <TextField
            size="small"
            type="number"
            label={t("postCard.width")}
            value={embedWidth}
            onChange={(e) => setEmbedWidth(Math.max(200, Number(e.target.value) || 0))}
            sx={{ flex: 1 }}
            inputProps={{ min: 200 }}
          />
          <TextField
            size="small"
            type="number"
            label={t("postCard.height")}
            value={embedHeight}
            onChange={(e) => setEmbedHeight(Math.max(150, Number(e.target.value) || 0))}
            sx={{ flex: 1 }}
            inputProps={{ min: 150 }}
          />
        </Box>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
          {t("postCard.preview")}
        </Typography>
        <Box
          sx={{
            borderRadius: 2,
            cornerShape: "squircle",
            border: 1,
            borderColor: "divider",
            overflow: "hidden",
            mb: 2,
            bgcolor: embedTheme === "dark" ? "#0d1117" : embedTheme === "light" ? "#fff" : "action.hover",
          }}
        >
          <iframe
            src={`/embed/p/${post._id}?theme=${embedTheme}`}
            title={t("postCard.embedPreview")}
            width="100%"
            height="240"
            style={{ border: 0, display: "block", maxWidth: "100%", colorScheme: "normal" }}
            loading="lazy"
          />
        </Box>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
          {t("postCard.htmlCode")}
        </Typography>
        <Box
          component="pre"
          sx={{
            m: 0,
            p: 1.5,
            borderRadius: 2,
            cornerShape: "squircle",
            bgcolor: "action.hover",
            border: 1,
            borderColor: "divider",
            overflowX: "auto",
            fontSize: 12,
            lineHeight: 1.6,
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
            fontFamily: "Consolas, Monaco, monospace",
          }}
        >
          {`<iframe src="${window.location.origin}/embed/p/${post._id}?theme=${embedTheme}" width="${embedWidth}" height="${embedHeight}" style="border:0;max-width:100%;color-scheme:normal" loading="lazy" title="Global post"></iframe>`}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { setEmbedOpen(false); setCopiedEmbed(false); }}>
          {t("postCard.close")}
        </Button>
        <Button
          variant="contained"
          startIcon={<CopySimple size={18} />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`<iframe src="${window.location.origin}/embed/p/${post._id}?theme=${embedTheme}" width="${embedWidth}" height="${embedHeight}" style="border:0;max-width:100%;color-scheme:normal" loading="lazy" title="Global post"></iframe>`);
              setCopiedEmbed(true);
              setTimeout(() => setCopiedEmbed(false), 1500);
            } catch {}
          }}
        >
          {copiedEmbed ? t("postCard.copied") : t("postCard.copyCode")}
        </Button>
      </DialogActions>
    </Dialog>
    <Dialog
      open={quoteOpen}
      onClose={() => setQuoteOpen(false)}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle sx={{ fontWeight: 800 }}>
        {t("postCard.quotePost")}
      </DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          multiline
          minRows={3}
          placeholder={t("postCard.addComment")}
          value={quoteText}
          onChange={(e) => setQuoteText(e.target.value)}
          inputProps={{ maxLength: 20000 }}
        />
        <Box
          sx={{
            mt: 1.5,
            p: 1.5,
            border: 1,
            borderColor: "divider",
            borderRadius: 2,
            cornerShape: "squircle",
          }}
        >
          <Typography variant="caption" color="text.secondary">
            @{poster.username}
          </Typography>
          <Typography
            variant="body2"
            sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
          >
            {(post.content || "").slice(0, 280)}
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setQuoteOpen(false)}>
          {t("postCard.cancel")}
        </Button>
        <Button
          variant="contained"
          onClick={handleQuote}
          disabled={!quoteText.trim() || quoting}
        >
          {quoting ? t("postCard.quoting") : t("postCard.quote")}
        </Button>
      </DialogActions>
    </Dialog>
    <Dialog
      open={historyOpen}
      onClose={() => setHistoryOpen(false)}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle sx={{ fontWeight: 800 }}>
        {t("postCard.editHistory")}
      </DialogTitle>
      <DialogContent dividers>
        {historyLoading ? (
          <CircularProgress size={20} />
        ) : history.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t("postCard.noPreviousVersions")}
          </Typography>
        ) : (
          <Stack spacing={1.5}>
            {history.map((entry, index) => (
              <Box key={entry.id}>
                <Typography variant="caption" color="text.secondary">
                  {index === 0
                    ? t("postCard.previousVersion")
                    : t("postCard.olderVersion")}{" "}
                  ·{" "}
                  <Moment fromNow>{entry.editedAt}</Moment>
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                >
                  {entry.content}
                </Typography>
                {index < history.length - 1 && <Divider sx={{ mt: 1.5 }} />}
              </Box>
            ))}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setHistoryOpen(false)}>
          {t("postCard.close")}
        </Button>
      </DialogActions>
    </Dialog>
    <Snackbar
      open={reportSent}
      autoHideDuration={3500}
      onClose={() => setReportSent(false)}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
    >
      <Alert
        severity="success"
        variant="filled"
        onClose={() => setReportSent(false)}
        sx={{ width: "100%" }}
      >
        {t("postCard.reportSentMessage")}
      </Alert>
    </Snackbar>
    </>
  );
};

export default React.memo(PostCard);
