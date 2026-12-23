import {
  Box,
  CircularProgress,
  Drawer,
  IconButton,
  Popover,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import React, { Suspense, useState } from "react";
import { Smiley, X as CloseIcon } from "@phosphor-icons/react";
import HorizontalStack from "./util/HorizontalStack";
import { useI18n } from "../helpers/i18n";

// The emoji dataset is heavy: load it only when the picker is first opened.
const EmojiPicker = React.lazy(() => import("emoji-picker-react"));

// Emoji picker with the full emoji set, categories and search.
// Desktop: anchored popover. Mobile: bottom sheet.
const EmojiPickerButton = ({ onSelect, size = 20 }) => {
  const { t } = useI18n();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [anchor, setAnchor] = useState(null);
  const open = Boolean(anchor);

  const close = () => setAnchor(null);

  const handleEmoji = (data) => {
    if (data && data.emoji) onSelect(data.emoji);
    close();
  };

  const pickerWidth = Math.min(
    360,
    Math.max(
      280,
      (typeof window !== "undefined" ? window.innerWidth : 360) - 32
    )
  );

  const picker = (
    <Box sx={{ borderRadius: "16px", overflow: "hidden", lineHeight: 0 }}>
      <Suspense
        fallback={
          <Box
            sx={{
              width: isMobile ? "100%" : pickerWidth,
              height: isMobile ? 380 : 430,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CircularProgress size={24} />
          </Box>
        }
      >
        <EmojiPicker
          onEmojiClick={handleEmoji}
          width={isMobile ? "100%" : pickerWidth}
          height={isMobile ? 380 : 430}
          theme={theme.palette.mode === "dark" ? "dark" : "light"}
          emojiStyle="native"
          lazyLoadEmojis
          autoFocusSearch={!isMobile}
          keepSearchFocus
          searchPlaceHolder={t("emoji.searchPlaceholder")}
          previewConfig={{ showPreview: false }}
        />
      </Suspense>
    </Box>
  );

  const header = (
    <HorizontalStack
      justifyContent="space-between"
      alignItems="center"
      sx={{ mb: 1 }}
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        {t("emoji.title")}
      </Typography>
      <IconButton
        size="small"
        onClick={close}
        aria-label={t("emoji.closeAria")}
      >
        <CloseIcon size={20} />
      </IconButton>
    </HorizontalStack>
  );

  return (
    <>
      <Tooltip title={t("emoji.add")} arrow>
        <span>
          <IconButton
            size="small"
            onClick={(e) => setAnchor(e.currentTarget)}
            aria-label={t("emoji.add")}
            aria-expanded={open}
          >
            <Smiley size={size} />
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
          <Box sx={{ flex: 1, overflowY: "auto", px: 1, pb: 2 }}>
            {picker}
          </Box>
        </Drawer>
      ) : (
        <Popover
          open={open}
          anchorEl={anchor}
          onClose={close}
          anchorOrigin={{ vertical: "top", horizontal: "left" }}
          transformOrigin={{ vertical: "bottom", horizontal: "left" }}
          slotProps={{
            paper: {
              sx: {
                p: 1.5,
                borderRadius: "16px",
                cornerShape: "squircle",
                mt: -1,
              },
            },
          }}
        >
          {header}
          {picker}
        </Popover>
      )}
    </>
  );
};

export default EmojiPickerButton;
