import { Box, Card, Stack, Typography } from "@mui/material";
import React from "react";
import { Link as RouterLink } from "react-router-dom";
import Logo from "./Logo";
import { useI18n } from "../helpers/i18n";

// Reads the metadata the site configured in public/index.html.
const meta = (selector) => {
  if (typeof document === "undefined") return "";
  const el = document.querySelector(selector);
  return el ? el.getAttribute("content") || "" : "";
};

const Footer = () => {
  const { t } = useI18n();
  const name = meta('meta[property="og:site_name"]') || "Global";

  return (
    <Box pb={3}>
      <Card>
        <Stack spacing={1.25}>
          <Stack
            direction="row"
            spacing={1.5}
            alignItems="center"
            justifyContent="space-between"
          >
            <Logo height={26} />
            <Typography variant="caption" color="text.secondary">
              © {new Date().getFullYear()} {name}
            </Typography>
          </Stack>
          <Stack
            direction="row"
            flexWrap="wrap"
            columnGap={2}
            rowGap={0.5}
            sx={{
              "& a": {
                color: "text.secondary",
                fontSize: 13,
                fontWeight: 500,
                transition: "color 0.15s ease",
                "&:hover": { color: "primary.main" },
              },
            }}
          >
            <RouterLink to="/privacy">{t("footer.privacy")}</RouterLink>
            <RouterLink to="/terms">{t("footer.terms")}</RouterLink>
            <RouterLink to="/cookies">{t("footer.cookies")}</RouterLink>
            <RouterLink to="/legal">{t("footer.legal")}</RouterLink>
            <RouterLink to="/wiki">{t("wiki.link")}</RouterLink>
          </Stack>
        </Stack>
      </Card>
    </Box>
  );
};

export default Footer;
