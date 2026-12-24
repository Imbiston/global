import { Box, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getPostImage } from "../../api/images";
import { useI18n } from "../../helpers/i18n";
import { setPageTitle } from "../../helpers/pageTitle";
import Loading from "../Loading";

// Public page behind https://glo-bal.vercel.app/img/<id> — displays an image
// stored in RTDB (used when the link is opened directly, shared, etc.).
const ImageView = () => {
  const { t } = useI18n();
  const { id } = useParams();
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    setPageTitle(t("image.pageTitle"));
    let cancelled = false;
    getPostImage(id)
      .then((image) => {
        if (cancelled) return;
        setState(
          image && image.url
            ? {
                status: "ready",
                url: image.url,
                width: image.width,
                height: image.height,
              }
            : { status: "error" }
        );
      })
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  return (
    <Box
      sx={{
        position: "fixed",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "background.default",
        overflow: "hidden",
      }}
    >
      {state.status === "loading" && <Loading minHeight={200} />}
      {state.status === "error" && (
        <Typography color="text.secondary">{t("image.notFound")}</Typography>
      )}
      {state.status === "ready" && (
        <Box
          component="img"
          src={state.url}
          alt={t("image.sharedAlt")}
          sx={{
            display: "block",
            maxWidth: "100%",
            maxHeight: "100%",
            width: "auto",
            height: "auto",
            objectFit: "contain",
            border: 0,
            outline: "none",
          }}
        />
      )}
    </Box>
  );
};

export default ImageView;
