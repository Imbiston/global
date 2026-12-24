import { Box, Stack, Typography } from "@mui/material";
import React, { useEffect } from "react";
import { useI18n } from "../../helpers/i18n";
import AuthBrandPanel from "../AuthBrandPanel";

// Same layout as the login page: waiting text on the left, brand panel on
// the right. The logo (tab icon and page) comes from the site URL, not from
// a bundled file.
const LOGO_URL = "https://glo-bal.vercel.app/assets/images/logo.png";

const SoonView = () => {
  const { t } = useI18n();

  useEffect(() => {
    // Tab icon from the site URL.
    let link = document.head.querySelector('link[rel="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.setAttribute("rel", "icon");
      document.head.appendChild(link);
    }
    link.setAttribute("href", LOGO_URL);
  }, []);

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        width: "100%",
        bgcolor: "background.default",
        color: "text.primary",
      }}
    >
      {/* Left half: the waiting message */}
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          px: { xs: 2, sm: 5 },
          py: 4,
          overflowY: "auto",
        }}
      >
        <Stack
          spacing={2.5}
          alignItems="center"
          sx={{ maxWidth: 480, textAlign: "center" }}
        >
          <Box
            component="img"
            src={LOGO_URL}
            alt="Global"
            sx={{ width: 76, height: 76, objectFit: "contain" }}
          />

          <Typography
            variant="h3"
            sx={{
              fontFamily: '"Lexend", sans-serif',
              fontWeight: 800,
              lineHeight: 1.15,
              fontSize: { xs: 34, sm: 44 },
            }}
          >
            {t("soon.title")}
          </Typography>

          <Typography
            variant="h6"
            color="text.secondary"
            sx={{ fontWeight: 400, lineHeight: 1.5 }}
          >
            {t("soon.subtitle")}
          </Typography>

          {/* Small waiting indicator in the brand blue */}
          <Box
            aria-hidden
            sx={{
              mt: 1,
              width: 72,
              height: 6,
              borderRadius: 999,
              bgcolor: "primary.main",
              animation: "soonPulse 1.8s ease-in-out infinite",
            }}
          />
        </Stack>
      </Box>

      {/* Right half: same brand panel as login / signup */}
      <AuthBrandPanel />
    </Box>
  );
};

export default SoonView;
