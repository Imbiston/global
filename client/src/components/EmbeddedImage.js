import { Box, CircularProgress, Typography } from "@mui/material";
import React, { useEffect, useRef, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { getPostImage, imageIdFromUrl } from "../api/images";
import { useI18n } from "../helpers/i18n";
import {
  analyzeMediaElement,
  reportSensitiveMedia,
} from "../helpers/mediaSafety";
import ImageLightbox from "./ImageLightbox";

// Renders an image stored in RTDB under /img/<id> — used by the Markdown
// renderer for URLs like https://glo-bal.vercel.app/img/<id>.
const cache = new Map();

// Resolves a page URL to a displayable image URL. Internal /img/<id>
// routes serve HTML, so the lightbox needs the underlying data URL.
export const resolveImageDisplay = async (src) => {
  const id = imageIdFromUrl(src);
  if (!id) return src;
  if (cache.has(id)) return cache.get(id).url;
  const data = await getPostImage(id);
  if (data && data.url) {
    const entry = {
      url: data.url,
      width: data.width || null,
      height: data.height || null,
    };
    cache.set(id, entry);
    return entry.url;
  }
  return src;
};

const EmbeddedImage = ({ src, alt, gallery, postId }) => {
  const { t } = useI18n();
  const [state, setState] = useState({ status: "loading" });
  const [viewerOpen, setViewerOpen] = useState(false);
  // Moderation: blur possible nudity / gore, and report it to the staff.
  const [flagged, setFlagged] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const checkedRef = useRef(false);

  const handleImageLoad = (e) => {
    if (checkedRef.current) return;
    checkedRef.current = true;
    const result = analyzeMediaElement(e.currentTarget);
    if (result.verdict === "sensitive") setFlagged(true);
    // Anything doubtful is reported too, even when it is not blurred.
    if (result.verdict !== "safe" && !result.skipped) {
      reportSensitiveMedia(postId, result);
    }
  };

  useEffect(() => {
    const id = imageIdFromUrl(src);
    if (!id) {
      setState({ status: "error" });
      return;
    }
    if (cache.has(id)) {
      setState({ status: "ready", ...cache.get(id) });
      return;
    }
    let cancelled = false;
    getPostImage(id)
      .then((data) => {
        if (cancelled) return;
        if (data && data.url) {
          const entry = {
            url: data.url,
            width: data.width || null,
            height: data.height || null,
          };
          cache.set(id, entry);
          setState({ status: "ready", ...entry });
        } else {
          setState({ status: "error" });
        }
      })
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Reserve the final box before the image bytes arrive: known
  // dimensions -> exact aspect-ratio, otherwise a typical 16:10 slot.
  const aspectRatio =
    state.width && state.height ? state.width / state.height : 16 / 10;

  if (state.status === "loading") {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          my: 1,
          border: "1px dashed",
          borderColor: "divider",
          borderRadius: 2,
          cornerShape: "squircle",
          aspectRatio: String(aspectRatio),
          maxHeight: "48vh",
        }}
      >
        <CircularProgress size={22} sx={{ alignSelf: "center" }} />
      </Box>
    );
  }

  if (state.status !== "ready") {
    const id = imageIdFromUrl(src);
    return (
      <Box
        component="a"
        href={id ? `/i/${id}` : src}
        target="_blank"
        rel="nofollow ugc noopener noreferrer"
        sx={{
          display: "block",
          my: 1,
          py: 2,
          px: 2,
          border: "1px dashed",
          borderColor: "divider",
          borderRadius: 2,
          cornerShape: "squircle",
          color: "text.secondary",
          fontSize: 14,
          textDecoration: "none",
          "&:hover": { borderColor: "primary.main", color: "primary.main" },
        }}
      >
        {t("media.imageUnavailable")}
      </Box>
    );
  }

  const urls = gallery && gallery.length ? gallery : [src];
  const viewerIndex = Math.max(0, urls.indexOf(src));

  return (
    <>
      <Box
        component="button"
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setViewerOpen(true);
        }}
        aria-label={alt || t("media.viewImage")}
        sx={{
          position: "relative",
          display: "block",
          width: "100%",
          maxWidth: "100%",
          my: 1,
          p: 0,
          border: "none",
          background: "none",
          cursor: "zoom-in",
          // Keep the blur strictly inside the media: it must never bleed
          // over the rest of the post (text, pseudo, actions).
          overflow: "hidden",
          borderRadius: 2,
          cornerShape: "squircle",
          "&:hover img": { opacity: 0.92 },
        }}
      >
        <Box
          component="img"
          src={state.url}
          alt={alt || ""}
          loading="lazy"
          decoding="async"
          onLoad={handleImageLoad}
          sx={{
            display: "block",
            maxWidth: "100%",
            width: "100%",
            height: "auto",
            borderRadius: 2,
            cornerShape: "squircle",
            transition: "filter 0.2s ease",
            filter: flagged && !revealed ? "blur(26px)" : "none",
          }}
        />
        {flagged && !revealed && (
          <Box
            role="button"
            tabIndex={0}
            aria-label={t("media.showAnyway")}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setRevealed(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                setRevealed(true);
              }
            }}
            sx={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 0.5,
              color: "#fff",
              textShadow: "0 1px 4px rgba(0,0,0,0.65)",
              cursor: "pointer",
            }}
          >
            <Warning size={24} />
            <Typography variant="caption" sx={{ fontWeight: 800 }}>
              {t("media.sensitive")}
            </Typography>
            <Typography variant="caption">
              {t("media.showAnyway")}
            </Typography>
          </Box>
        )}
      </Box>
      <ImageLightbox
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        urls={urls}
        startIndex={viewerIndex}
        resolve={resolveImageDisplay}
      />
    </>
  );
};

export default EmbeddedImage;
