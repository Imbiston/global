import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  Drawer,
  IconButton,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import React, { useEffect, useRef, useState } from "react";
import {
  X as CloseIcon,
  Gif as GifRounded,
  MagnifyingGlass as SearchRounded,
} from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";

const GIPHY_KEY = process.env.REACT_APP_GIPHY_API_KEY;
const API = "https://api.giphy.com/v1/gifs";

// Quick searches shown as chips: "" = trending.
const SUGGESTIONS = [
  { labelKey: "gif.trending", query: "" },
  { labelKey: "gif.happy", query: "happy" },
  { labelKey: "gif.love", query: "love" },
  { labelKey: "gif.lol", query: "lol" },
  { labelKey: "gif.wow", query: "wow" },
  { labelKey: "gif.sad", query: "sad" },
];

const previewUrl = (gif) =>
  gif?.images?.fixed_width_small?.url ||
  gif?.images?.fixed_height_small?.url ||
  gif?.images?.fixed_height?.url;

// GIF picker powered by the free GIPHY API.
// Requires REACT_APP_GIPHY_API_KEY in client/.env
// (free key: https://developers.giphy.com)
const GifPicker = ({ onSelect, size = 20 }) => {
  const { t } = useI18n();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  const close = () => {
    setOpen(false);
    if (abortRef.current) abortRef.current.abort();
  };

  const search = async (q) => {
    if (!GIPHY_KEY) {
      setError(t("gif.notConfigured"));
      setGifs([]);
      return;
    }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError("");
    try {
      const endpoint = q ? "search" : "trending";
      const params = new URLSearchParams({
        api_key: GIPHY_KEY,
        limit: "24",
        rating: "pg-13",
      });
      if (q) params.set("q", q);
      const res = await fetch(`${API}/${endpoint}?${params}`, {
        signal: controller.signal,
      });
      const json = await res.json();
      if (!controller.signal.aborted) {
        setGifs(Array.isArray(json.data) ? json.data : []);
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        setError(t("gif.loadFailed"));
        setGifs([]);
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  // Fetch on open and debounce while typing.
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    const timer = setTimeout(() => search(q), q ? 350 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query]);

  const pick = (gif) => {
    const url = gif?.images?.fixed_height?.url || gif?.images?.original?.url;
    if (url) onSelect(url);
    close();
  };

  const header = (
    <Stack direction="row" justifyContent="space-between" alignItems="center">
      <Stack direction="row" spacing={1} alignItems="center">
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            bgcolor: "primary.main",
            color: "primary.contrastText",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <GifRounded size={18} />
        </Box>
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t("gif.title")}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {t("gif.subtitle")}
          </Typography>
        </Box>
      </Stack>
      <IconButton
        size="small"
        onClick={close}
        aria-label={t("gif.closeAria")}
      >
        <CloseIcon size={20} />
      </IconButton>
    </Stack>
  );

  const tiles = loading
    ? Array.from({ length: 6 }).map((_, i) => (
        <Skeleton
          key={i}
          variant="rounded"
          sx={{ aspectRatio: "1 / 1", borderRadius: 2 }}
        />
      ))
    : gifs.map((gif) => (
        <Tooltip
          key={gif.id}
          title={gif.title || "GIF"}
          arrow
          placement="top"
        >
          <Box
            component="button"
            type="button"
            onClick={() => pick(gif)}
            sx={{
              p: 0,
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              cornerShape: "squircle",
              overflow: "hidden",
              cursor: "pointer",
              bgcolor: "action.hover",
              aspectRatio: "1 / 1",
              transition: "all 0.15s ease",
              "& img": {
                width: "100%",
                height: "100%",
                display: "block",
                objectFit: "cover",
              },
              "&:hover": {
                borderColor: "primary.main",
                boxShadow: 2,
              },
            }}
          >
            <img
              src={previewUrl(gif)}
              alt={gif.title || "GIF"}
              loading="lazy"
            />
          </Box>
        </Tooltip>
      ));

  const body = (
    <Stack spacing={1.5}>
      <TextField
        fullWidth
        placeholder={t("gif.searchPlaceholder")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        InputProps={{
          startAdornment: (
            <SearchRounded
              size={18}
              style={{ marginRight: 8, opacity: 0.6 }}
            />
          ),
          endAdornment: query ? (
            <IconButton
              size="small"
              onClick={() => setQuery("")}
              aria-label={t("gif.clearSearch")}
            >
              <CloseIcon size={20} />
            </IconButton>
          ) : null,
        }}
      />

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
        {SUGGESTIONS.map((s) => (
          <Chip
            key={s.labelKey}
            label={t(s.labelKey)}
            size="small"
            color={query === s.query ? "primary" : "default"}
            variant={query === s.query ? "filled" : "outlined"}
            onClick={() => setQuery(s.query)}
          />
        ))}
      </Box>

      {error && (
        <Stack spacing={1} alignItems="center" sx={{ py: 4 }}>
          <Typography color="error" variant="body2" textAlign="center">
            {error}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            onClick={() => search(query.trim())}
          >
            {t("gif.retry")}
          </Button>
        </Stack>
      )}

      {!error && !loading && gifs.length === 0 && (
        <Stack
          spacing={1}
          alignItems="center"
          sx={{ py: 6, color: "text.secondary" }}
        >
          <GifRounded size={40} />
          <Typography variant="body2">{t("gif.noResults")}</Typography>
        </Stack>
      )}

      {(loading || gifs.length > 0) && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            gap: 1,
          }}
        >
          {tiles}
        </Box>
      )}

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ textAlign: "right", pt: 0.5 }}
      >
        {t("gif.poweredBy")}{" "}
        <a
          href="https://giphy.com"
          target="_blank"
          rel="noreferrer"
          style={{ fontWeight: 700 }}
        >
          GIPHY
        </a>
      </Typography>
    </Stack>
  );

  return (
    <>
      <Tooltip title={t("gif.add")} arrow>
        <span>
          <IconButton
            size="small"
            onClick={() => setOpen(true)}
            aria-label={t("gif.add")}
            aria-expanded={open}
          >
            <GifRounded size={size} />
          </IconButton>
        </span>
      </Tooltip>

      {isMobile ? (
        <Drawer
          anchor="bottom"
          open={open}
          onClose={close}
          PaperProps={{
            sx: {
              borderRadius: "16px 16px 0 0",
              cornerShape: "squircle",
              height: "85dvh",
              display: "flex",
              flexDirection: "column",
            },
          }}
        >
          <Box sx={{ px: 2, pt: 1.5, pb: 1, flexShrink: 0 }}>{header}</Box>
          <Box sx={{ flex: 1, overflowY: "auto", px: 2, pb: 3 }}>
            {body}
          </Box>
        </Drawer>
      ) : (
        <Dialog
          open={open}
          onClose={close}
          maxWidth="md"
          fullWidth
          PaperProps={{
            sx: { borderRadius: "16px", cornerShape: "squircle" },
          }}
        >
          <DialogContent sx={{ p: 2 }}>
            <Box sx={{ mb: 2 }}>{header}</Box>
            {body}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};

export default GifPicker;
