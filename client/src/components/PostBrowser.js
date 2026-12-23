import { Button, Card, CircularProgress, Stack, Tab, Tabs, Typography } from "@mui/material";
import { Box } from "@mui/system";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { getPosts, getUserLikedPosts } from "../api/posts";
import { isLoggedIn } from "../helpers/authHelper";
import { get, ref } from "firebase/database";
import { db } from "../firebase";
import PostCard from "./PostCard";
import PostComposer from "./PostComposer";
import ErrorAlert from "./ErrorAlert";
import { PostFeedSkeleton } from "./SkeletonLoader";
import { useI18n } from "../helpers/i18n";

const PostBrowser = (props) => {
  const { t } = useI18n();
  const user = isLoggedIn();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(0);
  const [end, setEnd] = useState(false);
  const [sortBy, setSortBy] = useState("-createdAt");
  const [count, setCount] = useState(0);
  const [feedMode, setFeedMode] = useState(
    props.feedTabs && user ? "recommended" : "all"
  );

  const [search] = useSearchParams();
  const [effect, setEffect] = useState(false);
  const [pinnedPostId, setPinnedPostId] = useState(null);
  const sentinelRef = useRef(null);
  // Refs keep the observer from firing twice for the same page while React
  // has not re-rendered yet (fast scroll).
  const loadingRef = useRef(false);
  const pageRef = useRef(0);

  // Infinite scroll: load the next page when the bottom sentinel is near.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || end || loading) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) fetchPosts();
      },
      { rootMargin: "300px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end, loading, posts.length]);

  // The pinned post (if any) is shown first on a profile.
  useEffect(() => {
    const uid =
      props.profileUser && (props.profileUser._id || props.profileUser.userId);
    if (!uid || props.contentType !== "posts") {
      setPinnedPostId(null);
      return undefined;
    }
    let cancelled = false;
    const load = () =>
      get(ref(db, `profils/${uid}/pinnedPost`))
        .then((snap) => {
          if (!cancelled) setPinnedPostId(snap.exists() ? snap.val() : null);
        })
        .catch(() => {});
    load();
    window.addEventListener("Global:pinned-changed", load);
    return () => {
      cancelled = true;
      window.removeEventListener("Global:pinned-changed", load);
    };
  }, [props.profileUser, props.contentType]);

  const searchValue = (search && (search.get("q") || search.get("search"))) || "";
  const searchExists = searchValue.length > 0;

  const fetchPosts = async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    const newPage = pageRef.current + 1;
    pageRef.current = newPage;
    setPage(newPage);

    let query = {
      page: newPage,
      sortBy,
      following: feedMode === "following",
      recommended: feedMode === "recommended",
    };

    let data;

    try {
      if (props.contentType === "posts") {
        if (props.profileUser) {
          query.author = props.profileUser.username;
          query.authorId =
            props.profileUser._id || props.profileUser.userId || undefined;
        }
        if (searchExists) query.search = searchValue;

        data = await getPosts(user && user.token, query);
      } else if (props.contentType === "liked") {
        data = await getUserLikedPosts(
          props.profileUser._id,
          user && user.token,
          query
        );
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }

    data = data || {};

    if ((data.data && data.data.length < 10) || data.error) {
      setEnd(true);
    }

    // "Media" tab: only posts that actually contain an image / GIF.
    let pagePosts = data.data || [];
    if (props.mediaOnly) {
      pagePosts = pagePosts.filter(
        (p) => /!\[[^\]]*\]\([^)]*\)/.test(p.content || "") || !!p.image
      );
    }

    // Surface read failures instead of silently showing "0 posts".
    setError(data.error || null);
    if (!data.error) {
      // Recommended ranking can shift between pages — never show a post twice
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p._id));
        return [
          ...prev,
          ...pagePosts.filter((p) => !seen.has(p._id)),
        ];
      });
      setCount(data.count || 0);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, [sortBy, effect, feedMode]);

  const handleFeedMode = (e, newValue) => {
    setPosts([]);
    pageRef.current = 0;
    setPage(0);
    setEnd(false);
    setFeedMode(newValue);
  };

  useEffect(() => {
    setPosts([]);
    pageRef.current = 0;
    setPage(0);
    setEnd(false);
    setEffect(!effect);
  }, [search]);

  const removePost = useCallback((removedPost) => {
    setPosts((prev) => prev.filter((post) => post._id !== removedPost._id));
  }, []);

  // A post published from the left-nav dialog (or anywhere else) should
  // appear in the feed without a manual reload.
  useEffect(() => {
    const onCreated = () => {
      setPosts([]);
      pageRef.current = 0;
      setPage(0);
      setEnd(false);
      setEffect((e) => !e);
    };
    window.addEventListener("Global:post-created", onCreated);
    return () => window.removeEventListener("Global:post-created", onCreated);
  }, []);

  const handleBackToTop = () => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "smooth",
    });
    // Some mobile browsers keep a residual scroll offset — force it back
    // to 0 if the smooth scroll didn't fully reach the top.
    setTimeout(() => {
      const y = window.scrollY || document.documentElement.scrollTop;
      if (y > 50) {
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }
    }, 700);
  };

  return (
    <>
      <Stack spacing={0}>
        {props.feedTabs && user && props.contentType === "posts" && (
          <Card
            sx={{
              p: 0,
              position: "sticky",
              top: 0,
              zIndex: 1100,
              bgcolor: "background.paper",
              borderBottom: 1,
              borderColor: "divider",
            }}
          >
            <Tabs
              value={feedMode}
              onChange={handleFeedMode}
              variant="fullWidth"
            >
              <Tab label={t("feed.forYou")} value="recommended" />
              <Tab label={t("feed.subscriptions")} value="following" />
            </Tabs>
          </Card>
        )}
        {props.createPost && user && (
          <PostComposer
            onCreated={(post) =>
              setPosts((prev) =>
                prev.some((p) => p._id === post._id) ? prev : [post, ...prev]
              )
            }
          />
        )}

        {searchExists && (
          <Box>
            <Typography variant="h5" gutterBottom>
              {t("search.showingFor", { query: searchValue })}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              {t("search.resultsFound", { count })}
            </Typography>
          </Box>
        )}

        {error && (
          <Box sx={{ py: 1 }}>
            <ErrorAlert error={error} />
          </Box>
        )}

        <Stack
          spacing={0}
          sx={{
            borderBottom: 1,
            borderColor: "divider",
          }}
        >
          {(() => {
            const pinned = pinnedPostId
              ? posts.find((p) => p._id === pinnedPostId)
              : null;
            const ordered = pinned
              ? [pinned, ...posts.filter((p) => p._id !== pinnedPostId)]
              : posts;
            return ordered.map((post) => (
              <PostCard
                preview="primary"
                key={post._id}
                post={post}
                removePost={removePost}
                isPinned={post._id === pinnedPostId}
              />
            ));
          })()}

          {loading &&
            (posts.length === 0 ? (
              <PostFeedSkeleton />
            ) : (
              <Stack py={2} alignItems="center">
                <CircularProgress size={22} />
              </Stack>
            ))}
          {/* Infinite scroll: this sentinel loads the next page as soon as
              it gets near the viewport (no "Load more" button). */}
          <Box ref={sentinelRef} sx={{ height: 1 }} aria-hidden />
          {end && (
            <Stack
              py={5}
              alignItems="center"
              sx={{ width: "100%", textAlign: "center" }}
            >
              <Typography variant="h5" color="text.secondary" gutterBottom>
                {posts.length > 0 ? (
                  <>{t("feed.allViewed")}</>
                ) : (
                  <>{props.emptyLabel || t("feed.noPosts")}</>
                )}
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={handleBackToTop}
                sx={{ borderRadius: 999, textTransform: "none", px: 2.5 }}
              >
                {t("feed.backToTop")}
              </Button>
            </Stack>
          )}
        </Stack>
      </Stack>
    </>
  );
};

export default PostBrowser;
