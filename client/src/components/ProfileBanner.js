import { Box, CircularProgress, Stack, Typography } from "@mui/material";
import { PencilSimple as Edit } from "@phosphor-icons/react";
import React, { useEffect, useState } from "react";
import { useResolvedImage } from "../hooks/useResolvedImage";
import { useI18n } from "../helpers/i18n";
import ImageLightbox from "./ImageLightbox";

// Every profile shows a banner: the custom image when one is set,
// otherwise a plain blue background. When `onEdit` is provided, hovering
// the banner shows a pencil overlay that opens the image picker.
const ProfileBanner = ({
  bannerUrl,
  bannerColor,
  onEdit,
  onImageError,
  uploading = false,
  editLabel,
}) => {
  const { t } = useI18n();
  const label = editLabel || t("profileBanner.changeBanner");
  const [failed, setFailed] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const resolvedBannerUrl = useResolvedImage(
    typeof bannerUrl === "string" ? bannerUrl : ""
  );
  useEffect(() => setFailed(false), [resolvedBannerUrl]);

  // Never feed an arbitrary stored string into CSS: only a real hex color.
  const safeColor =
    typeof bannerColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(bannerColor)
      ? bannerColor
      : undefined;

  const custom = !failed && !!resolvedBannerUrl;

  const frameSx = {
    height: { xs: 72, sm: 160 },
    alignSelf: "stretch",
    flexShrink: 0,
    // Bleed to the card edges (card padding is 12px on mobile, 16px+ on desktop)
    mx: { xs: -1.5, sm: -2 },
    mt: { xs: -1.5, sm: -2 },
    // Square top edge (it sits on the card's top edge), rounded bottom.
    borderRadius: "0 0 16px 16px",
    // Same continuous curve as buttons (Apple-style squircle).
    cornerShape: "squircle",
    position: "relative",
    overflow: "hidden",
    bgcolor: custom ? "grey.300" : safeColor || "primary.main",
  };

  const activate = (e) => {
    if (!uploading && onEdit) onEdit(e);
  };

  return (
    <Box sx={frameSx}>
      {custom && (
        <>
          <Box
            component="img"
            src={resolvedBannerUrl}
            alt=""
            onError={() => {
              setFailed(true);
              if (onImageError) onImageError();
            }}
            onClick={() => {
              if (!onEdit) setViewerOpen(true);
            }}
            sx={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              cursor: onEdit ? "default" : "zoom-in",
            }}
          />
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,0.25) 100%)",
            }}
          />
        </>
      )}

      {onEdit && (
        <Box
          role="button"
          tabIndex={0}
          aria-label={label}
          onClick={activate}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              activate(e);
            }
          }}
          sx={{
            position: "absolute",
            inset: 0,
            zIndex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            bgcolor: "rgba(0,0,0,0.38)",
            cursor: uploading ? "default" : "pointer",
            opacity: 0,
            transition: "opacity 150ms ease",
            "&:hover, &:focus-visible": { opacity: 1, outline: "none" },
            // Touch devices have no hover: keep the affordance visible.
            "@media (hover: none)": {
              opacity: 1,
              bgcolor: "rgba(0,0,0,0.22)",
            },
          }}
        >
          {uploading ? (
            <CircularProgress size={26} sx={{ color: "#fff" }} />
          ) : (
            <Stack alignItems="center" spacing={0.5}>
              <Edit size={28} color="#fff" />
              <Typography
                variant="caption"
                sx={{ color: "#fff", fontWeight: 600 }}
              >
                {label}
              </Typography>
            </Stack>
          )}
        </Box>
      )}

      <ImageLightbox
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        urls={resolvedBannerUrl ? [resolvedBannerUrl] : []}
        startIndex={0}
      />
    </Box>
  );
};

export default ProfileBanner;
