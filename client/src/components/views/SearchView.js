import {
  Box,
  Button,
  Card,
  Container,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  X as CloseRounded,
  ClockCounterClockwise as HistoryRounded,
  MagnifyingGlass as SearchRounded,
} from "@phosphor-icons/react";
import { getRecommendedUsers, searchUsers } from "../../api/users";
import { getPosts } from "../../api/posts";
import { isLoggedIn } from "../../helpers/authHelper";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import PostCard from "../PostCard";
import Sidebar from "../Sidebar";
import UserEntry from "../UserEntry";
import { PostFeedSkeleton, UserFeedSkeleton } from "../SkeletonLoader";
import { useI18n } from "../../helpers/i18n";

const HISTORY_KEY = "Global:recentSearches";
const MAX_HISTORY = 8;

const readHistory = () => {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY));
    return Array.isArray(value) ? value.filter((t) => typeof t === "string") : [];
  } catch (e) {
    return [];
  }
};

const writeHistory = (list) => {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch (e) {
    // Storage can be unavailable (private mode) - history is optional.
  }
};

const SearchView = () => {
  const { t } = useI18n();
  const user = isLoggedIn();
  const [search, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(
    search.get("q") || search.get("search") || ""
  );
  const [history, setHistory] = useState(readHistory);
  const [suggested, setSuggested] = useState(null);
  const [users, setUsers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [postsPage, setPostsPage] = useState(0);
  const [postsEnd, setPostsEnd] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);

  // Sync the field when the URL ?q= param changes (e.g. trend chips)
  useEffect(() => {
    const s = search.get("q") || search.get("search") || "";
    setQuery((prev) => (prev === s ? prev : s));
  }, [search]);

  // Searches opened from a link are remembered too.
  useEffect(() => {
    const q = (search.get("q") || search.get("search") || "").trim();
    if (!q) return;
    setHistory((prev) => {
      const next = [q, ...prev.filter((t) => t !== q)].slice(0, MAX_HISTORY);
      writeHistory(next);
      return next;
    });
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    getRecommendedUsers({ size: 5 }).then((data) => {
      if (!cancelled) setSuggested(data || []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Live search: suggestions update as you type, no Enter needed.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setUsers([]);
      setPosts([]);
      setSearched(false);
      setPostsPage(0);
      setPostsEnd(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setPostsEnd(false);
      const [userResults, postResults] = await Promise.all([
        searchUsers(q),
        getPosts(user && user.token, {
          page: 1,
          sortBy: "-createdAt",
          search: q,
        }),
      ]);
      setUsers(userResults || []);
      const newPosts = postResults && postResults.data ? postResults.data : [];
      setPosts(newPosts);
      setPostsPage(1);
      if (!postResults || newPosts.length < 10) setPostsEnd(true);
      setSearching(false);
      setSearched(true);
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const loadMorePosts = async () => {
    const q = query.trim();
    if (!q || loadingMorePosts || postsEnd) return;
    setLoadingMorePosts(true);
    const nextPage = postsPage + 1;
    const postResults = await getPosts(user && user.token, {
      page: nextPage,
      sortBy: "-createdAt",
      search: q,
    });
    const newPosts = postResults && postResults.data ? postResults.data : [];
    setPosts((prev) => [...prev, ...newPosts]);
    setPostsPage(nextPage);
    if (!postResults || newPosts.length < 10) setPostsEnd(true);
    setLoadingMorePosts(false);
  };

  const commit = (term) => {
    const q = String(term || "").trim();
    if (!q) return;
    setQuery(q);
    setHistory((prev) => {
      const next = [q, ...prev.filter((t) => t !== q)].slice(0, MAX_HISTORY);
      writeHistory(next);
      return next;
    });
    setSearchParams({ q });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    commit(query);
  };

  const clearHistory = () => {
    writeHistory([]);
    setHistory([]);
  };

  const hasQuery = query.trim().length > 0;

  return (
    <Container component="main">
      <Navbar hideOnLg />
      <GridLayout
        left={
          <Stack spacing={0}>
            <Card sx={{ p: 2 }}>
              <Box component="form" onSubmit={handleSubmit}>
                <TextField
                  fullWidth
                  autoFocus
                  placeholder={t("search.placeholder")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  inputProps={{ "aria-label": t("search.aria") }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Box
                          component="span"
                          sx={{ display: "inline-flex", color: "text.secondary" }}
                        >
                          <SearchRounded size={22} />
                        </Box>
                      </InputAdornment>
                    ),
                    endAdornment: query ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          onClick={() => {
                            setQuery("");
                            setSearchParams({});
                          }}
                          aria-label={t("search.clearSearch")}
                        >
                          <CloseRounded size={20} />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                    sx: {
                      height: 48,
                      borderRadius: "999px",
                      bgcolor: "action.hover",
                      fontSize: 16,
                      "& fieldset": { border: "none" },
                      "&:hover fieldset": { border: "none" },
                      "&.Mui-focused fieldset": { border: "none" },
                    },
                  }}
                />
              </Box>
            </Card>

            {!hasQuery && history.length > 0 && (
              <Card sx={{ p: 2 }}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 1 }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {t("search.recent")}
                  </Typography>
                  <Button size="small" onClick={clearHistory}>
                    {t("search.clear")}
                  </Button>
                </Stack>
                <Stack spacing={0}>
                  {history.map((term) => (
                    <Stack
                      key={term}
                      direction="row"
                      spacing={1.25}
                      alignItems="center"
                      onClick={() => commit(term)}
                      sx={{
                        py: 0.75,
                        px: 0.75,
                        borderRadius: 2,
                        cornerShape: "squircle",
                        cursor: "pointer",
                        "&:hover": { bgcolor: "action.hover" },
                      }}
                    >
                      <Box
                        component="span"
                        sx={{
                          display: "inline-flex",
                          color: "text.secondary",
                          flexShrink: 0,
                        }}
                      >
                        <HistoryRounded size={20} />
                      </Box>
                      <Typography variant="body2" noWrap sx={{ flex: 1 }}>
                        {term}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Card>
            )}

            {!hasQuery && (
              <Card sx={{ p: 2 }}>
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 700, mb: 1 }}
                >
                  {t("search.suggested")}
                </Typography>
                {suggested === null ? (
                  <UserFeedSkeleton count={3} />
                ) : suggested.length > 0 ? (
                  <Stack spacing={0.5}>
                    {suggested.map((u) => (
                      <UserEntry
                        key={u.userId || u.username}
                        user={u}
                      />
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {t("search.noSuggestions")}
                  </Typography>
                )}
              </Card>
            )}

            {hasQuery && users.length > 0 && (
              <Card sx={{ p: 2 }}>
                <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
                  {t("search.profiles")}
                </Typography>
                <Stack spacing={0.5}>
                  {users.map((u) => (
                    <UserEntry key={u.userId || u.username} user={u} />
                  ))}
                </Stack>
              </Card>
            )}

            {hasQuery &&
              (searching ? (
                <PostFeedSkeleton />
              ) : searched && users.length === 0 && posts.length === 0 ? (
                <Card sx={{ p: 4, textAlign: "center" }}>
                  <Typography color="text.secondary">
                    {t("search.noResults", { query: query.trim() })}
                  </Typography>
                </Card>
              ) : posts.length > 0 ? (
                <Card sx={{ p: 2 }}>
                  <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
                    {t("search.posts")}
                  </Typography>
                  <Stack spacing={2}>
                    {posts.map((post) => (
                      <PostCard
                        preview="primary"
                        key={post._id}
                        post={post}
                      />
                    ))}
                  </Stack>
                  {!postsEnd && (
                    <Box sx={{ pt: 2, textAlign: "center" }}>
                      <Button variant="outlined" onClick={loadMorePosts} disabled={loadingMorePosts}>
                        {loadingMorePosts ? t("search.loading") : t("search.loadMore")}
                      </Button>
                    </Box>
                  )}
                </Card>
              ) : null)}
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default SearchView;
