import { Card, IconButton, Skeleton, Stack, Typography } from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Hash as TagIcon, ArrowsClockwise as ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { getAllPosts } from "../api/posts";
import { useI18n } from "../helpers/i18n";
import HorizontalStack from "./util/HorizontalStack";
import StackedAvatars from "./StackedAvatars";

const STOPWORDS = new Set(
  "the and for are with this that from have has was were will would could should about into over after before your yours their theirs what when where which while been being does doing done make made many much some such only also very just like get got".split(
    " "
  )
);

// Right-column trends card: one single list mixing hashtags (weighted x2)
// and frequent words, computed from the recent posts the viewer can read.
const TopHashtags = () => {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);

  const fetchTags = async () => {
    setLoading(true);
    const startedAt = Date.now();
    try {
      const all = await getAllPosts();
      const recent = [...all]
        .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))
        .slice(0, 40);

      const counts = {};
      // Term -> usernames of the people who posted it (newest first).
      const authors = {};
      const addAuthor = (term, name) => {
        if (!name) return;
        const list = authors[term] || (authors[term] = []);
        if (!list.includes(name)) list.push(name);
      };

      recent.forEach((post) => {
        const text = (
          (post.title || "") + " " + (post.content || "")
        ).toLowerCase();
        (text.match(/#[\p{L}\p{N}_]+/gu) || []).forEach((tag) => {
          counts[tag] = (counts[tag] || 0) + 2;
          addAuthor(tag, post.posterPseudo);
        });
        text
          .replace(/#[\p{L}\p{N}_]+/gu, " ")
          .replace(/https?:\/\/\S+/g, " ")
          .split(/[^\p{L}\p{N}_]+/u)
          .forEach((word) => {
            if (word.length > 4 && !STOPWORDS.has(word)) {
              counts[word] = (counts[word] || 0) + 1;
              addAuthor(word, post.posterPseudo);
            }
          });
      });

      setItems(
        Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          // Only the top 3 trends.
          .slice(0, 3)
          .map(([term, count]) => ({
            term,
            count,
            // At most 3 avatars, sometimes only 1 or 2.
            actors: (authors[term] || []).slice(0, 3),
            to: term.startsWith("#")
              ? "/tag/" + encodeURIComponent(term.slice(1))
              : "/search?" + new URLSearchParams({ q: term }),
          }))
      );
    } catch (e) {
      setItems([]);
    } finally {
      // Keep the skeleton visible for a moment: even an instant load shows
      // that something was loaded.
      const elapsed = Date.now() - startedAt;
      if (elapsed < 500) {
        await new Promise((resolve) => setTimeout(resolve, 500 - elapsed));
      }
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTags();
  }, []);

  return (
    <Card>
      <Stack spacing={2}>
        <HorizontalStack justifyContent="space-between">
          <HorizontalStack spacing={1}>
            <TagIcon size={18} weight="regular" />
            <Typography>{t("sidebar.trends")}</Typography>
          </HorizontalStack>
          <IconButton
            sx={{ padding: 0, "&:hover": { bgcolor: "transparent", color: "#fff" } }}
            onClick={fetchTags}
            disabled={loading}
            aria-label={t("sidebar.trends")}
          >
            <ArrowsClockwiseIcon size={24} weight="regular" />
          </IconButton>
        </HorizontalStack>
        {loading ? (
          // Skeleton that mirrors the trend rows while reloading.
          <Stack spacing={0.25}>
            {[0, 1, 2].map((i) => (
              <Stack
                key={i}
                direction="row"
                alignItems="center"
                spacing={1.5}
                sx={{ px: 1, py: 0.75 }}
              >
                <Skeleton variant="text" width={32} height={24} />
                <Stack spacing={0.25} sx={{ flex: 1, minWidth: 0 }}>
                  <Skeleton
                    variant="text"
                    width={i === 0 ? "60%" : i === 1 ? "45%" : "35%"}
                    height={18}
                  />
                  <Skeleton variant="text" width="28%" height={12} />
                </Stack>
                <Skeleton variant="circular" width={22} height={22} />
                <Skeleton
                  variant="circular"
                  width={22}
                  height={22}
                  sx={{ ml: -1.5 }}
                />
              </Stack>
            ))}
          </Stack>
        ) : items.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t("tag.none")}
          </Typography>
        ) : (
          <Stack spacing={0.25}>
            {items.map((item, idx) => (
              <Stack
                key={item.term}
                component={Link}
                to={item.to}
                direction="row"
                alignItems="center"
                spacing={1.5}
                sx={{
                  textDecoration: "none",
                  color: "inherit",
                  px: 1,
                  py: 0.75,
                  borderRadius: 2,
                  cornerShape: "squircle",
                  "&:hover": { bgcolor: "action.hover" },
                }}
              >
                <Typography
                  component="span"
                  variant="body1"
                  sx={{
                    minWidth: 32,
                    fontSize: 18,
                    lineHeight: 1.2,
                    fontWeight: 800,
                    color: "#fff",
                  }}
                >
                  #{idx + 1}
                </Typography>
                <Stack spacing={0} sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{ fontWeight: 600, color: "text.primary", fontSize: 16 }}
                  >
                    {item.term}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t("sidebar.postsCount", { count: item.count })}
                  </Typography>
                </Stack>
                {item.actors.length > 0 && (
                  <StackedAvatars
                    usernames={item.actors}
                    size={32}
                    max={3}
                  />
                )}
              </Stack>
            ))}
          </Stack>
        )}
      </Stack>
    </Card>
  );
};

export default TopHashtags;
