import {
  Box,
  CircularProgress,
  Dialog,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  X as CloseIcon,
  CaretLeft as ChevronLeftIcon,
  CaretRight as ChevronRightIcon,
  Copy as ContentCopyIcon,
  Check as CheckIcon,
  ArrowSquareOut as OpenInNewIcon,
  ShareNetwork as ShareIcon,
} from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";

// Full-screen-ish image viewer opened when clicking an image in a post.
// Supports zoom (click toggles 2x), copy URL, open in new tab and
// prev/next navigation when the post contains several images.
//
// `urls`        — ordered list of page URLs (what gets copied/shared)
// `startIndex`  — index of the image that was clicked
// `resolve`     — (pageUrl) => display URL (string or Promise<string>).
//                 Needed because internal /img/<id> links are SPA routes,
//                 not raw image bytes.
const ImageLightbox = ({ open, onClose, urls = [], startIndex = 0, resolve }) => {
  const { t } = useI18n();
  const [index, setIndex] = useState(startIndex);
  const [display, setDisplay] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const cacheRef = useRef(new Map());

  const count = urls.length;
  const pageUrl = urls[index];

  // Reset state whenever the lightbox opens or the start image changes
  useEffect(() => {
    if (open) {
      setIndex(startIndex);
      setCopied(false);
    }
  }, [open, startIndex]);

  // Resolve the displayable URL for the current slide
  useEffect(() => {
    if (!open || !pageUrl) return;
    let cancelled = false;
    const cached = cacheRef.current.get(pageUrl);
    if (cached) {
      setDisplay(cached);
      setLoading(false);
      return;
    }
    setLoading(true);
    setDisplay(null);
    Promise.resolve(resolve ? resolve(pageUrl) : pageUrl)
      .then((url) => {
        if (cancelled) return;
        cacheRef.current.set(pageUrl, url);
        setDisplay(url);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        cacheRef.current.set(pageUrl, pageUrl);
        setDisplay(pageUrl);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, pageUrl, resolve]);

  // Arrow keys navigate between images
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, count]);

  const go = useCallback(
    (dir) => {
      setIndex((i) => Math.min(count - 1, Math.max(0, i + dir)));
    },
    [count]
  );

  const copyUrl = async () => {
    if (!pageUrl) return;
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      // Clipboard can fail on insecure contexts — fallback to prompt
      window.prompt(t("lightbox.copyPrompt"), pageUrl);
    }
  };

  // Native share sheet when available (mobile), copy URL otherwise
  const share = async () => {
    if (!pageUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({ url: pageUrl });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    await copyUrl();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      BackdropProps={{
        style: {
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          backgroundColor: "rgba(0, 0, 0, 0.72)",
        },
      }}
      PaperProps={{
        onClick: (e) => {
          // The viewer is a portal: without this, clicks would bubble back
          // through React to the post card and open the post too.
          e.stopPropagation();
          const el = e.target;
          // Clicks on the image or on a control should not close the viewer.
          if (el && el.closest && el.closest("img, button, a, input")) return;
          onClose();
        },
        sx: {
          bgcolor: "transparent",
          color: "#fff",
          boxShadow: "none",
          border: 0,
          width: "min(1100px, 96vw)",
          maxWidth: "96vw",
          height: "min(90dvh, 900px)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        },
      }}
    >
      {/* Top bar — counter + close */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          px: 1.5,
          py: 1,
          flexShrink: 0,
        }}
      >
        <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.7)" }}>
          {count > 1 ? `${index + 1} / ${count}` : ""}
        </Typography>
        <IconButton
          size="small"
          onClick={onClose}
          aria-label={t("lightbox.closeAria")}
          sx={{ color: "#fff" }}
        >
          <CloseIcon size={18} />
        </IconButton>
      </Box>

      {/* Image area — arrows sit on the image's left/right edges */}
      <Box
        sx={{
          position: "relative",
          flex: 1,
          minHeight: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          px: 1,
        }}
      >
        {loading ? (
          <CircularProgress sx={{ color: "#fff" }} />
        ) : display ? (
          <Box
            component="img"
            src={display}
            alt=""
            sx={{
              display: "block",
              maxWidth: "100%",
              maxHeight: "100%",
              objectFit: "contain",
              borderRadius: 2,
              cornerShape: "squircle",
              userSelect: "none",
            }}
          />
        ) : null}

        {count > 1 && index > 0 && (
          <IconButton
            onClick={() => go(-1)}
            aria-label={t("lightbox.previous")}
            sx={{
              position: "absolute",
              left: 6,
              top: "50%",
              transform: "translateY(-50%)",
              bgcolor: "rgba(0,0,0,0.55)",
              color: "#fff",
              "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
            }}
          >
            <ChevronLeftIcon size={24} />
          </IconButton>
        )}
        {count > 1 && index < count - 1 && (
          <IconButton
            onClick={() => go(1)}
            aria-label={t("lightbox.next")}
            sx={{
              position: "absolute",
              right: 6,
              top: "50%",
              transform: "translateY(-50%)",
              bgcolor: "rgba(0,0,0,0.55)",
              color: "#fff",
              "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
            }}
          >
            <ChevronRightIcon size={24} />
          </IconButton>
        )}
      </Box>

      {/* Bottom bar — share / copy / open, centered */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 1,
          py: 1.25,
          flexShrink: 0,
        }}
      >
        <Tooltip title={t("lightbox.share")} arrow>
          <span>
            <IconButton
              onClick={share}
              aria-label={t("lightbox.share")}
              sx={{ color: "#fff", bgcolor: "rgba(255,255,255,0.12)", "&:hover": { bgcolor: "rgba(255,255,255,0.25)" } }}
            >
              <ShareIcon size={18} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={copied ? t("lightbox.copied") : t("lightbox.copyUrl")} arrow>
          <span>
            <IconButton
              onClick={copyUrl}
              aria-label={t("lightbox.copyUrl")}
              sx={{ color: "#fff", bgcolor: "rgba(255,255,255,0.12)", "&:hover": { bgcolor: "rgba(255,255,255,0.25)" } }}
            >
              {copied ? <CheckIcon size={18} color="#2e7d32" /> : <ContentCopyIcon size={18} />}
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={t("lightbox.openNewTab")} arrow>
          <span>
            <IconButton
              component="a"
              href={pageUrl}
              target="_blank"
              rel="nofollow ugc noopener noreferrer"
              aria-label={t("lightbox.openNewTab")}
              sx={{ color: "#fff", bgcolor: "rgba(255,255,255,0.12)", "&:hover": { bgcolor: "rgba(255,255,255,0.25)" } }}
            >
              <OpenInNewIcon size={18} />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
    </Dialog>
  );
};

export default ImageLightbox;
