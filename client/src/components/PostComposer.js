import {
  Box,
  Button,
  Card,
  IconButton,
  Paper,
  Popper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useRef, useState } from "react";
import { createPost, getPost, getAllPosts } from "../api/posts";
import { searchUsers } from "../api/users";
import { isLoggedIn } from "../helpers/authHelper";
import EmojiPickerButton from "./EmojiPickerButton";
import ErrorAlert from "./ErrorAlert";
import ImageUploadButton from "./ImageUploadButton";
import GifPicker from "./GifPicker";
import HorizontalStack from "./util/HorizontalStack";
import { ChartBar, PencilSimple } from "@phosphor-icons/react";
import UserAvatar from "./UserAvatar";
import { useI18n } from "../helpers/i18n";

// Compact composer used at the top of the feed and inside the Post
// dialog. Title is auto-derived from the first line of the content —
// the API still requires a non-empty title for search indexing.
const PostComposer = ({ onCreated, autoFocus = false, large = false, footer }) => {
  const user = isLoggedIn();
  const { t } = useI18n();
  const [content, setContent] = useState(
    () => localStorage.getItem("Global:draft:post") || ""
  );
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [pollOpen, setPollOpen] = useState(false);
  const [pollOptions, setPollOptions] = useState(["", ""]);
  // @mention / #hashtag autocompletion at the caret.
  const [suggest, setSuggest] = useState(null);
  const tagPoolRef = useRef([]);
  const suggestTimer = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    getAllPosts()
      .then((list) => {
        const tags = new Set();
        (list || []).forEach((p) => {
          (String(p.content || "").match(/#[\p{L}\p{N}_]+/gu) || []).forEach(
            (tag) => tags.add(tag.slice(1).toLowerCase())
          );
        });
        tagPoolRef.current = [...tags];
      })
      .catch(() => {});
    return () => clearTimeout(suggestTimer.current);
  }, []);

  const insertSuggestion = (item) => {
    if (!suggest) return;
    const { sigil, start, end } = suggest;
    const insert = sigil + item + " ";
    const next = content.slice(0, start) + insert + content.slice(end);
    setContent(next);
    setSuggest(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const pos = start + insert.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const updateSuggest = (value, caret) => {
    clearTimeout(suggestTimer.current);
    if (caret == null) {
      setSuggest(null);
      return;
    }
    const before = value.slice(0, caret);
    const match = before.match(/(^|[\s([{])[@#]([\p{L}\p{N}_.]*)$/u);
    if (!match) {
      setSuggest(null);
      return;
    }
    const sigil = before[match.index + match[1].length];
    const queryText = match[2] || "";
    const start = caret - queryText.length - 1;

    if (sigil === "#") {
      const q = queryText.toLowerCase();
      const items = tagPoolRef.current
        .filter((tag) => tag.startsWith(q) && tag !== q)
        .slice(0, 6);
      setSuggest(items.length ? { sigil, start, end: caret, items, index: 0 } : null);
      return;
    }

    // Mentions: show the box right away, fill it after a short debounce.
    setSuggest({ sigil, start, end: caret, query: queryText, items: [], index: 0 });
    suggestTimer.current = setTimeout(async () => {
      const users = await searchUsers(queryText).catch(() => []);
      const items = (users || [])
        .map((u) => u.username)
        .filter(Boolean)
        .slice(0, 6);
      setSuggest((prev) =>
        prev && prev.sigil === "@" && prev.query === queryText
          ? items.length
            ? { ...prev, items, index: 0 }
            : null
          : prev
      );
    }, 180);
  };

  // Keep the draft locally so closing the page doesn't lose it.
  useEffect(() => {
    try {
      localStorage.setItem("Global:draft:post", content);
    } catch (e) {
      // Storage can be unavailable (private mode) - drafts are optional.
    }
  }, [content]);

  const insertImage = (url, alt = "") => {
    setContent((c) => {
      const sep = c && !c.endsWith("\n") ? "\n" : "";
      return `${c}${sep}![${alt}](${url})\n`;
    });
  };

  // Insert at the caret position and restore focus/caret after the emoji
  const insertEmoji = (emoji) => {
    const el = inputRef.current;
    const start = el ? el.selectionStart : content.length;
    const end = el ? el.selectionEnd : content.length;
    setContent(content.slice(0, start) + emoji + content.slice(end));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = content.trim();
    if (!text || loading) return;
    if (pollOpen) {
      const validOpts = pollOptions.map((o) => String(o || "").trim()).filter(Boolean);
      if (validOpts.length < 2) {
        setServerError(t("post.poll.minOptions"));
        return;
      }
    }

    setLoading(true);
    setServerError("");
    const data = await createPost(
      { content: text, poll: pollOpen ? { options: pollOptions } : null },
      user
    );
    setLoading(false);

    if (data && data.error) {
      setServerError(data.error);
      return;
    }

    setContent("");
    setPollOpen(false);
    setPollOptions(["", ""]);
    window.dispatchEvent(new Event("Global:post-created"));

    // Fetch the full post JSON so the feed can prepend it instantly
    if (data && data._id) {
      const post = await getPost(data._id);
      if (post && !post.error) onCreated && onCreated(post);
    }
  };

  if (!user) return null;

  return (
    <Card
      variant={large ? "elevation" : "outlined"}
      elevation={0}
      sx={{ p: 1.25 }}
    >
      <Box
        component="form"
        onSubmit={handleSubmit}
      >
        <HorizontalStack spacing={1.5} alignItems="center">
          <UserAvatar width={44} height={44} username={user.username} />
          <TextField
            fullWidth
            multiline
            minRows={large ? 4 : 1}
            maxRows={large ? 14 : 10}
            autoFocus={autoFocus}
            placeholder={t("post.placeholder")}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              updateSuggest(e.target.value, e.target.selectionStart);
            }}
            onKeyDown={(e) => {
              if (!suggest || !suggest.items.length) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setSuggest((s) =>
                  s
                    ? {
                        ...s,
                        index:
                          (s.index +
                            (e.key === "ArrowDown" ? 1 : s.items.length - 1)) %
                          s.items.length,
                      }
                    : s
                );
              } else if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                insertSuggestion(suggest.items[suggest.index]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                setSuggest(null);
              }
            }}
            onBlur={() => setSuggest(null)}
            inputProps={{ "aria-label": t("post.writeAria"), maxLength: 600 }}
            inputRef={inputRef}
            variant="standard"
            InputProps={{ disableUnderline: true }}
            sx={{
              mt: 0,
              "& .MuiInputBase-input": { fontSize: "1.15rem" },
            }}
          />
        </HorizontalStack>

        {suggest && suggest.items.length > 0 && (
          <Popper
            open
            anchorEl={inputRef.current}
            placement="bottom-start"
            sx={{ zIndex: 1500 }}
            modifiers={[{ name: "offset", options: { offset: [0, 4] } }]}
          >
            <Paper
              elevation={6}
              sx={{
                minWidth: 220,
                maxWidth: 340,
                borderRadius: 2,
                cornerShape: "squircle",
                border: 1,
                borderColor: "divider",
                overflow: "hidden",
              }}
            >
              {suggest.items.map((item, i) => (
                <Box
                  key={suggest.sigil + item}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertSuggestion(item);
                  }}
                  onMouseEnter={() =>
                    setSuggest((s) => (s ? { ...s, index: i } : s))
                  }
                  sx={{
                    px: 1.5,
                    py: 0.75,
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    cursor: "pointer",
                    bgcolor:
                      i === suggest.index ? "action.selected" : "transparent",
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {suggest.sigil}
                    {item}
                  </Typography>
                </Box>
              ))}
            </Paper>
          </Popper>
        )}

        {pollOpen && (
          <Box sx={{ mt: 1, pl: { xs: 0, sm: "56px" } }}>
            {pollOptions.map((option, index) => (
              <TextField
                key={index}
                fullWidth
                size="small"
                placeholder={t("post.poll.option", { n: index + 1 })}
                value={option}
                onChange={(e) =>
                  setPollOptions((prev) =>
                    prev.map((value, i) => (i === index ? e.target.value : value))
                  )
                }
                inputProps={{ maxLength: 120 }}
                sx={{ mb: 1 }}
              />
            ))}
            <Stack direction="row" spacing={1}>
              {pollOptions.length < 4 && (
                <Button
                  size="small"
                  onClick={() => setPollOptions((prev) => [...prev, ""])}
                >
                  {t("post.poll.addOption")}
                </Button>
              )}
              <Button
                size="small"
                color="inherit"
                onClick={() => {
                  setPollOpen(false);
                  setPollOptions(["", ""]);
                }}
              >
                {t("post.poll.remove")}
              </Button>
            </Stack>
          </Box>
        )}

        <HorizontalStack
          spacing={1}
          alignItems="center"
          sx={{ mt: "-4px", pl: { xs: 0, sm: "56px" } }}
        >
          <ImageUploadButton onUploaded={insertImage} />
          <GifPicker onSelect={insertImage} />
          <EmojiPickerButton onSelect={insertEmoji} />
          <IconButton
            size="small"
            onClick={() => setPollOpen((value) => !value)}
            aria-label={t("post.togglePoll")}
            color={pollOpen ? "primary" : "default"}
          >
            <ChartBar size={20} weight={pollOpen ? "fill" : "regular"} />
          </IconButton>
          <Box sx={{ flex: 1 }} />
          {(() => {
            // Ring that fills up to the limit. From 90% used it also shows
            // how many characters are left (orange), in red under 20 left.
            const max = 600;
            const used = content.length;
            const ratio = Math.min(1, used / max);
            const remaining = Math.max(0, max - used);
            const radius = 9;
            const circumference = 2 * Math.PI * radius;
            const nearLimit = remaining <= 20;
            const showNumber = ratio >= 0.9;
            const color = nearLimit
              ? "#d32f2f"
              : ratio >= 0.9
              ? "#ed6c02"
              : "primary.main";
            return (
              <Box
                title={`${used} / ${max}`}
                sx={{
                  position: "relative",
                  width: 24,
                  height: 24,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  mr: 1,
                  color,
                  transition: "color 0.3s ease",
                }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24">
                  <circle
                    cx="12"
                    cy="12"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    opacity="0.2"
                  />
                  <circle
                    cx="12"
                    cy="12"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - ratio)}
                    transform="rotate(-90 12 12)"
                    style={{ transition: "stroke-dashoffset 0.2s ease" }}
                  />
                </svg>
                {showNumber && (
                  <Box
                    component="span"
                    sx={{
                      position: "absolute",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 9,
                      fontWeight: 800,
                      lineHeight: 1,
                      color: "inherit",
                      transition: "color 0.3s ease",
                    }}
                  >
                    {remaining}
                  </Box>
                )}
              </Box>
            );
          })()}
          <Button
            type="submit"
            variant="contained"
            disabled={loading || !content.trim()}
            startIcon={<PencilSimple size={18} weight="bold" />}
            sx={{ ml: "auto", borderRadius: 999, px: 3, textTransform: "none", fontWeight: 700 }}
          >
            {loading ? t("post.posting") : t("common.post")}
          </Button>
        </HorizontalStack>

        {serverError && (
          <Box sx={{ mt: 1 }}>
            <ErrorAlert error={serverError} />
          </Box>
        )}
      </Box>
      {footer && (
        <Box sx={{ mt: 1.5, mx: -2, mb: -2, borderTop: 1, borderColor: "divider" }}>
          {footer}
        </Box>
      )}
    </Card>
  );
};

export default PostComposer;
