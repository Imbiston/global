import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { useI18n } from "../helpers/i18n";

// Intercepts clicks on links that would leave Global and asks for
// confirmation in a dialog before opening them in a new tab.
const ExternalLinkGuard = () => {
  const { t } = useI18n();
  const [url, setUrl] = useState(null);

  useEffect(() => {
    const isExternal = (href) => {
      try {
        const target = new URL(href, window.location.href);
        if (target.protocol !== "http:" && target.protocol !== "https:") {
          return null;
        }
        if (target.hostname === window.location.hostname) return null;
        return target;
      } catch (e) {
        return null;
      }
    };

    const onClick = (e) => {
      if (e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target;
      const anchor =
        target && target.closest ? target.closest("a[href]") : null;
      if (!anchor) return;

      const external = isExternal(anchor.getAttribute("href"));
      if (!external) return;

      e.preventDefault();
      e.stopPropagation();
      setUrl(external.href);
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const confirm = () => {
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    setUrl(null);
  };

  return (
    <Dialog
      open={Boolean(url)}
      onClose={() => setUrl(null)}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>{t("externalLink.title")}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary">
          {t("externalLink.aboutToLeave")}
        </Typography>
        <Typography
          variant="body2"
          sx={{ mt: 1, fontWeight: 600, wordBreak: "break-all" }}
        >
          {url}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setUrl(null)}>{t("externalLink.cancel")}</Button>
        <Button variant="contained" onClick={confirm}>
          {t("externalLink.continue")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ExternalLinkGuard;
