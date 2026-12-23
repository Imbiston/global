import { Box, Button, Skeleton, Stack, Typography } from "@mui/material";
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowsClockwise,
  Article,
  ChartBar,
  ChatCircle,
  Clock,
  Eye,
  Heart,
  TrendUp,
} from "@phosphor-icons/react";
import { getAllPosts } from "../api/posts";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import { SettingsSection } from "./settings/SettingsUI";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const num = (value) => Number(value) || 0;
const postId = (post) => post._id || post.id;
const createdAt = (post) => num(post.createdAt);

const formatCount = (value) => {
  try {
    return new Intl.NumberFormat().format(Math.round(value));
  } catch (e) {
    return String(Math.round(value));
  }
};

const StatTile = ({ icon: Icon, label, value }) => (
  <Box
    sx={{
      p: 1.5,
      minWidth: 0,
      borderRadius: 2,
      cornerShape: "squircle",
      border: "1px solid",
      borderColor: "divider",
    }}
  >
    <Stack
      direction="row"
      spacing={0.75}
      alignItems="center"
      sx={{ color: "text.secondary" }}
    >
      <Icon size={18} weight="duotone" />
      <Typography variant="caption" noWrap>
        {label}
      </Typography>
    </Stack>
    <Typography
      variant="h6"
      sx={{ fontWeight: 800, mt: 0.5, lineHeight: 1.1 }}
    >
      {value}
    </Typography>
  </Box>
);

const MetricBox = ({ label, value, hint }) => (
  <Box
    sx={{
      flex: 1,
      minWidth: 0,
      p: 1.5,
      borderRadius: 2,
      cornerShape: "squircle",
      border: "1px solid",
      borderColor: "divider",
    }}
  >
    <Typography variant="caption" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
      {value}
    </Typography>
    {hint && (
      <Typography variant="caption" color="text.secondary">
        {hint}
      </Typography>
    )}
  </Box>
);

// Section title with a small icon, matching the settings pages.
const SectionTitle = ({ icon: Icon, children }) => (
  <Stack direction="row" spacing={1} alignItems="center">
    <Box sx={{ color: "primary.main", display: "flex" }}>
      <Icon size={18} weight="bold" />
    </Box>
    <span>{children}</span>
  </Stack>
);

const CreatorStats = ({ user: userProp }) => {
  const { t } = useI18n();
  const user = userProp || isLoggedIn();
  const userId = user && user.userId;
  const [posts, setPosts] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setPosts([]);
      return undefined;
    }
    setPosts(null);
    getAllPosts()
      .then((all) => {
        if (cancelled) return;
        setPosts((all || []).filter((post) => post.posterId === userId));
      })
      .catch(() => {
        if (!cancelled) setPosts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const stats = useMemo(() => {
    const list = posts || [];
    const totals = list.reduce(
      (acc, post) => {
        acc.likes += num(post.likeCount);
        acc.comments += num(post.commentCount);
        acc.views += num(post.viewCount);
        acc.reposts += num(post.repostCount);
        return acc;
      },
      { likes: 0, comments: 0, views: 0, reposts: 0 }
    );

    const count = list.length;
    const cutoff = Date.now() - WEEK_MS;
    const recent = list.filter((post) => createdAt(post) >= cutoff);

    const topPost = list.length
      ? list
          .slice()
          .sort((a, b) => num(b.likeCount) - num(a.likeCount))[0]
      : null;

    const interactions = totals.likes + totals.comments + totals.reposts;

    return {
      count,
      totals,
      avgLikes: count ? totals.likes / count : 0,
      engagementRate: totals.views
        ? (interactions / totals.views) * 100
        : 0,
      topPost,
      recentCount: recent.length,
      recentLikes: recent.reduce((sum, post) => sum + num(post.likeCount), 0),
    };
  }, [posts]);

  const loading = posts === null;
  const hasData = !loading && posts.length > 0;

  return (
    <Stack spacing={0}>
      <SettingsSection
        title={
          <SectionTitle icon={ChartBar}>{t("stats.title")}</SectionTitle>
        }
        last={!hasData}
      >
        {loading ? (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
              gap: 1,
            }}
          >
            {[0, 1, 2, 3, 4].map((index) => (
              <Skeleton
                key={index}
                variant="rounded"
                height={68}
                sx={{ borderRadius: 2, cornerShape: "squircle" }}
              />
            ))}
          </Box>
        ) : posts.length === 0 ? (
          <Stack
            spacing={1}
            alignItems="center"
            sx={{ py: 4, textAlign: "center", color: "text.secondary" }}
          >
            <ChartBar size={32} weight="duotone" />
            <Typography sx={{ fontWeight: 700 }}>{t("stats.empty")}</Typography>
            <Typography variant="body2">{t("stats.emptyHint")}</Typography>
          </Stack>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
              gap: 1,
            }}
          >
            <StatTile
              icon={Article}
              label={t("stats.posts")}
              value={formatCount(stats.count)}
            />
            <StatTile
              icon={Heart}
              label={t("stats.likes")}
              value={formatCount(stats.totals.likes)}
            />
            <StatTile
              icon={ChatCircle}
              label={t("stats.comments")}
              value={formatCount(stats.totals.comments)}
            />
            <StatTile
              icon={Eye}
              label={t("stats.views")}
              value={formatCount(stats.totals.views)}
            />
            <StatTile
              icon={ArrowsClockwise}
              label={t("stats.reposts")}
              value={formatCount(stats.totals.reposts)}
            />
          </Box>
        )}
      </SettingsSection>

      {hasData && (
        <>
          <SettingsSection
            title={
              <SectionTitle icon={TrendUp}>{t("stats.averages")}</SectionTitle>
            }
          >
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <MetricBox
                label={t("stats.avgLikes")}
                value={stats.avgLikes.toFixed(1)}
              />
              <MetricBox
                label={t("stats.engagementRate")}
                value={stats.engagementRate.toFixed(1) + "%"}
                hint={t("stats.engagementHint")}
              />
            </Stack>
          </SettingsSection>

          {stats.topPost && (
            <SettingsSection title={t("stats.topPost")}>
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  cornerShape: "squircle",
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Typography
                  variant="body2"
                  sx={{
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                    overflowWrap: "anywhere",
                  }}
                >
                  {(stats.topPost.content || "").trim() || t("stats.noText")}
                </Typography>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{ mt: 1 }}
                >
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <Heart size={16} weight="fill" color="#e91e63" />
                    <Typography variant="caption" color="text.secondary">
                      {formatCount(num(stats.topPost.likeCount))}
                    </Typography>
                  </Stack>
                  <Button
                    size="small"
                    component={Link}
                    to={"/p/" + postId(stats.topPost)}
                    endIcon={<ArrowRight size={16} />}
                    sx={{ textTransform: "none" }}
                  >
                    {t("stats.viewPost")}
                  </Button>
                </Stack>
              </Box>
            </SettingsSection>
          )}

          <SettingsSection
            title={
              <SectionTitle icon={Clock}>
                {t("stats.last7Days")}
              </SectionTitle>
            }
            last
          >
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <MetricBox
                label={t("stats.posts7")}
                value={formatCount(stats.recentCount)}
              />
              <MetricBox
                label={t("stats.likes7")}
                value={formatCount(stats.recentLikes)}
              />
            </Stack>
          </SettingsSection>
        </>
      )}
    </Stack>
  );
};

export default CreatorStats;
