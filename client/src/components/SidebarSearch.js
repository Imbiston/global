import {
  Box,
  Card,
  ClickAwayListener,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MagnifyingGlass as SearchIcon,
  ClockCounterClockwise as HistoryIcon,
  Hash as TagIcon,
  User as PersonIcon,
} from "@phosphor-icons/react";
import { getAllPosts } from "../api/posts";
import { searchUsers } from "../api/users";
import { useI18n } from "../helpers/i18n";

const HISTORY_KEY = "Global:recentSearches";
const MAX_SUGGESTIONS = 7;
const STOPWORDS = new Set(
  "the and for are with this that from have has was were will would could should about into over after before your yours their theirs what when where which while been being does doing done make made many much some such only also very just like get got".split(
    " "
  )
);

const readHistory = () => {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY));
    return Array.isArray(value) ? value.filter((x) => typeof x === "string") : [];
  } catch (e) {
    return [];
  }
};

const remember = (term) => {
  const q = String(term || "").trim();
  if (!q) return;
  try {
    const next = [q, ...readHistory().filter((x) => x !== q)].slice(0, 8);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch (e) {
    // Storage can be unavailable (private mode) - history is optional.
  }
};

// Search box pinned at the top of the right sidebar: a large, filled pill
// with the icon on the left and no visible outline. Typing opens a dropdown
// with matching recent searches, profiles and hashtags/words from recent posts.
const SidebarSearch = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [history, setHistory] = useState(readHistory);
  const [termCounts, setTermCounts] = useState({});
  const [people, setPeople] = useState([]);
  const inputRef = useRef(null);

  // Build the term vocabulary once from the recent readable posts (the same
  // source as the Trends card), so suggestions stay relevant and local.
  useEffect(() => {
    let cancelled = false;
    getAllPosts()
      .then((all) => {
        if (cancelled || !Array.isArray(all)) return;
        const counts = {};
        [...all]
          .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))
          .slice(0, 40)
          .forEach((post) => {
            const text = (
              (post.title || "") + " " + (post.content || "")
            ).toLowerCase();
            (text.match(/#[\p{L}\p{N}_]+/gu) || []).forEach((tag) => {
              counts[tag] = (counts[tag] || 0) + 2;
            });
            text
              .replace(/#[\p{L}\p{N}_]+/gu, " ")
              .replace(/https?:\/\/\S+/g, " ")
              .split(/[^\p{L}\p{N}_]+/u)
              .forEach((word) => {
                if (word.length > 3 && !STOPWORDS.has(word)) {
                  counts[word] = (counts[word] || 0) + 1;
                }
              });
          });
        setTermCounts(counts);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced profile lookup while typing.
  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setPeople([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const results = await searchUsers(q);
        if (!cancelled) setPeople((results || []).slice(0, 3));
      } catch (e) {
        if (!cancelled) setPeople([]);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  const rows = useMemo(() => {
    const q = search.trim();
    if (!q) return [];
    const lower = q.toLowerCase();
    const list = [];
    const seen = new Set();

    // Direct "search everything for <q>" action always comes first.
    list.push({
      key: "search",
      type: "search",
      label: q,
      to: "/search?" + new URLSearchParams({ q }),
    });

    const add = (row) => {
      const id = row.type + ":" + row.label.toLowerCase();
      if (seen.has(id)) return;
      seen.add(id);
      list.push(row);
    };

    // Recent searches containing what was typed.
    history
      .filter((term) => term.toLowerCase().includes(lower))
      .slice(0, 3)
      .forEach((term) =>
        add({
          key: "history:" + term,
          type: "history",
          label: term,
          to: "/search?" + new URLSearchParams({ q: term }),
        })
      );

    // Profiles whose username matches.
    people.forEach((user) => {
      const label = "@" + user.username;
      add({
        key: "person:" + user.username,
        type: "person",
        label,
        to: "/@" + user.username,
      });
    });

    // Hashtags and frequent words from recent posts.
    Object.entries(termCounts)
      .filter(([term]) => term.toLowerCase().includes(lower))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .forEach(([term]) =>
        add({
          key: "term:" + term,
          type: "term",
          label: term,
          to: term.startsWith("#")
            ? "/tag/" + encodeURIComponent(term.slice(1))
            : "/search?" + new URLSearchParams({ q: term }),
        })
      );

    return list.slice(0, MAX_SUGGESTIONS);
  }, [search, history, people, termCounts]);

  const showDropdown = open && rows.length > 0;

  const go = (row) => {
    const q = row ? row.label : search.trim();
    if (!q) return;
    if (row && row.type !== "person") remember(q);
    else remember(search.trim());
    setHistory(readHistory());
    setSearch("");
    setOpen(false);
    setActive(-1);
    inputRef.current?.blur();
    navigate(row ? row.to : "/search?" + new URLSearchParams({ q }));
  };

  const submit = (e) => {
    e.preventDefault();
    if (active >= 0 && rows[active]) {
      go(rows[active]);
      return;
    }
    go(null);
  };

  const handleKeyDown = (e) => {
    if (!showDropdown) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, -1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };

  const iconFor = (type) => {
    if (type === "history") return <HistoryIcon size={18} weight="regular" />;
    if (type === "person") return <PersonIcon size={18} weight="regular" />;
    if (type === "term") return <TagIcon size={18} weight="regular" />;
    return <SearchIcon size={18} weight="regular" />;
  };

  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Box
        component="form"
        onSubmit={submit}
        sx={{
          // Pinned at the top of the right rail: it never moves by even a
          // pixel while the page (and the cards below) scrolls.
          position: "sticky",
          top: 0,
          zIndex: 20,
          // Internal padding only: the sticky box itself starts at 0, so its
          // position matches the pill's resting spot exactly.
          pt: 1,
          bgcolor: "background.default",
          // Soft fade below the pill, drawn outside the layout so the gap to
          // the next card stays identical to the gap between all cards.
          "&::after": {
            content: '""',
            position: "absolute",
            left: 0,
            right: 0,
            top: "100%",
            // Same as the Stack gap: the fade ends right at the next card.
            height: 8,
            pointerEvents: "none",
            background: (theme) =>
              `linear-gradient(to bottom, ${theme.palette.background.default}, transparent)`,
          },
        }}
      >
        <TextField
          fullWidth
          inputRef={inputRef}
          placeholder={t("search.placeholder")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          inputProps={{ "aria-label": t("search.aria"), autoComplete: "off" }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Box
                  component="span"
                  sx={{ display: "inline-flex", color: "text.secondary" }}
                >
                  <SearchIcon size={22} />
                </Box>
              </InputAdornment>
            ),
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
        {showDropdown && (
          <Card
            className="search-suggestions"
            role="listbox"
            aria-label={t("search.suggestions")}
            sx={{
              position: "absolute",
              left: 0,
              right: 0,
              top: "calc(100% + 4px)",
              zIndex: 30,
              p: 0.5,
              borderRadius: 3,
              // Fully opaque surface: the right-rail Card override uses a
              // translucent action.hover background, which would let the
              // cards underneath show through the dropdown.
              bgcolor: (theme) =>
                theme.palette.mode === "dark" ? "#20242a" : "#f5f5f5",
              backgroundImage: "none",
              border: "1px solid",
              borderColor: "divider",
              boxShadow: 8,
            }}
          >
            <Stack spacing={0.25}>
              {rows.map((row, i) => (
                <Stack
                  key={row.key}
                  role="option"
                  aria-selected={active === i}
                  direction="row"
                  alignItems="center"
                  spacing={1.25}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(row)}
                  sx={{
                    px: 1.25,
                    py: 0.85,
                    borderRadius: 2,
                    cornerShape: "squircle",
                    cursor: "pointer",
                    bgcolor: (theme) =>
                      active === i
                        ? theme.palette.mode === "dark"
                          ? "#2b3138"
                          : "#e8e8e8"
                        : "transparent",
                    color: "text.secondary",
                  }}
                >
                  <Box component="span" sx={{ display: "inline-flex" }}>
                    {iconFor(row.type)}
                  </Box>
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 15,
                      fontWeight: active === i ? 700 : 500,
                      color: "text.primary",
                    }}
                  >
                    {row.label}
                  </Typography>
                  {row.type === "person" && (
                    <Typography variant="caption" color="text.secondary">
                      {t("search.profiles")}
                    </Typography>
                  )}
                </Stack>
              ))}
            </Stack>
          </Card>
        )}
      </Box>
    </ClickAwayListener>
  );
};

export default SidebarSearch;
