import { Button, Paper, Stack, Typography } from "@mui/material";
import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useI18n } from "../helpers/i18n";

const CONSENT_KEY = "cookieConsent";

const CookieConsent = () => {
  const location = useLocation();
  const { t } = useI18n();
  const [visible, setVisible] = useState(
    () => !localStorage.getItem(CONSENT_KEY)
  );

  // Embedded posts are shown inside third-party iframes: no notice there.
  if (location.pathname.startsWith("/embed/")) return null;

  if (!visible) return null;

  // Only essential storage is used, so no consent choice is needed:
  // this is an information notice that can simply be acknowledged.
  const handleDismiss = () => {
    localStorage.setItem(CONSENT_KEY, "acknowledged");
    setVisible(false);
  };

  return (
    <Paper
      elevation={6}
      sx={{
        position: "fixed",
        bottom: 16,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 1300,
        p: 2,
        maxWidth: 560,
        width: "calc(100% - 32px)",
      }}
    >
      <Stack spacing={1.5}>
        <Typography variant="subtitle1">{t("cookies.title")}</Typography>
        <Typography variant="body2" color="text.secondary">
          {t("cookies.text")} <Link to="/cookies">{t("cookies.policy")}</Link>.
        </Typography>
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          <Button size="small" variant="contained" onClick={handleDismiss}>
            {t("cookies.ok")}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
};

export default CookieConsent;
