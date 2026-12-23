import { CircularProgress, Stack, Typography } from "@mui/material";
import React from "react";
import { useI18n } from "../helpers/i18n";

// Compact, centered loader. It only occupies the area of the element that
// is actually loading (no full-page overlay), and skeletons are preferred
// for feeds.
const Loading = ({ label, size = 28, minHeight = 120 }) => {
  const { t } = useI18n();
  return (
    <Stack
      role="status"
      aria-live="polite"
      aria-label={label || t("loading.default")}
      alignItems="center"
      justifyContent="center"
      spacing={1.5}
      sx={{ width: "100%", minHeight, py: 3 }}
    >
      <CircularProgress size={size} thickness={4} />
      {label ? (
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
      ) : null}
    </Stack>
  );
};

export default Loading;
