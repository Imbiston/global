import { Box, CircularProgress } from "@mui/material";
import React, { useEffect, useState } from "react";
import { getPostImage, imageIdFromUrl } from "../api/images";

// Renders an image stored in RTDB under /img/<id> — used by the Markdown
// renderer for URLs like https://wouaff.web.app/img/<id>.
const cache = new Map();

const EmbeddedImage = ({ src, alt }) => {
  const [state, setState] = useState({ status: "loading" });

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
          aspectRatio: String(aspectRatio),
          maxHeight: 500,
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
        href={id ? `/img/${id}` : src}
        target="_blank"
        rel="noreferrer"
        sx={{
          display: "block",
          my: 1,
          py: 2,
          px: 2,
          border: "1px dashed",
          borderColor: "divider",
          borderRadius: 2,
          color: "text.secondary",
          fontSize: 14,
          textDecoration: "none",
          "&:hover": { borderColor: "primary.main", color: "primary.main" },
        }}
      >
        Image unavailable — open the image link
      </Box>
    );
  }

  return (
    <Box
      component="a"
      href={`/img/${imageIdFromUrl(src)}`}
      target="_blank"
      rel="noreferrer"
      sx={{ display: "block", my: 1 }}
    >
      <Box
        component="img"
        src={state.url}
        alt={alt || ""}
        width={state.width || undefined}
        height={state.height || undefined}
        loading="lazy"
        decoding="async"
        sx={{
          display: "block",
          width: "100%",
          maxWidth: "100%",
          height: "auto",
          maxHeight: 500,
          objectFit: "contain",
          aspectRatio: state.width && state.height ? undefined : String(aspectRatio),
          borderRadius: 2,
          border: "1px solid",
          borderColor: "divider",
          backgroundColor: "action.hover",
        }}
      />
    </Box>
  );
};

export default EmbeddedImage;
