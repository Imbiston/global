import { Box } from "@mui/material";
import React from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { useI18n } from "../helpers/i18n";

// Same height as the feed tabs bar ("For you" / "Subscriptions").
const GoBack = () => {
  const { t } = useI18n();
  return (
    <Box
      component={Link}
      to="/"
      sx={{
        display: "flex",
        alignItems: "center",
        // Space between the arrow and the label.
        gap: 2,
        minHeight: 48,
        px: 2,
        borderBottom: 1,
        borderColor: "divider",
        bgcolor: "background.paper",
        color: "text.primary",
        fontWeight: 700,
        fontSize: 18,
        lineHeight: 1.2,
        textDecoration: "none !important",
        "&:hover": { color: "primary.main" },
      }}
    >
      <ArrowLeft size={26} weight="bold" style={{ flexShrink: 0 }} />
      {t("goBack.toPosts")}
    </Box>
  );
};

export default GoBack;
