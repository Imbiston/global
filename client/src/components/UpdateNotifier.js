import { Alert, Button, Snackbar } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useI18n } from "../helpers/i18n";

// Tells the visitor when a newer version of the site has been deployed.
// The running bundle is compared with the deployed asset manifest; a reload
// then loads the new version (a hard reload bypasses the cache if needed).
const currentBundlePath = () => {
  const script = document.querySelector('script[src*="/static/js/main."]');
  if (!script) return "";
  try {
    return new URL(script.getAttribute("src"), window.location.origin).pathname;
  } catch (e) {
    return "";
  }
};

const UpdateNotifier = () => {
  const { t } = useI18n();
  const [outdated, setOutdated] = useState(false);

  useEffect(() => {
    const mine = currentBundlePath();
    if (!mine) return undefined;
    let cancelled = false;

    const check = async () => {
      try {
        // never from the cache: we want the deployed manifest
        const res = await fetch("/asset-manifest.json", { cache: "no-store" });
        if (!res.ok) return;
        const manifest = await res.json();
        const main = manifest && manifest.files && manifest.files["main.js"];
        if (!main || cancelled) return;
        const latest = new URL(main, window.location.origin).pathname;
        if (latest !== mine) setOutdated(true);
      } catch (e) {
        // offline or blocked: just retry later
      }
    };

    check();
    const timer = setInterval(check, 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, []);

  return (
    <Snackbar
      open={outdated}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      sx={{ mb: { xs: 9, lg: 2 } }}
    >
      <Alert
        severity="info"
        variant="filled"
        sx={{
          // Same pill radius as the buttons.
          borderRadius: 999,
          cornerShape: "squircle",
          px: 2,
          // Fixed height: the bar never grows, and everything is on one line.
          height: 44,
          py: 0,
          alignItems: "center",
          "& .MuiAlert-icon": {
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            m: 0,
            mr: 1,
            py: 0,
            alignSelf: "center",
          },
          "& .MuiAlert-message": {
            display: "flex",
            alignItems: "center",
            py: 0,
            lineHeight: 1.2,
          },
          "& .MuiAlert-action": {
            display: "flex",
            alignItems: "center",
            alignSelf: "center",
            m: 0,
            pt: 0,
            pl: 1,
          },
        }}
        action={
          <Button
            color="inherit"
            size="small"
            onClick={() => window.location.reload()}
            sx={{
              fontWeight: 700,
              alignSelf: "center",
              minHeight: 0,
              height: 28,
              py: 0,
              px: 2,
              ml: 1,
              fontSize: 13.5,
              lineHeight: 1,
              borderRadius: 999,
            }}
          >
            {t("update.reload")}
          </Button>
        }
      >
        {t("update.available")}
      </Alert>
    </Snackbar>
  );
};

export default UpdateNotifier;
