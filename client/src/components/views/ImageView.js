import { Box, CircularProgress, Container, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getPostImage } from "../../api/images";
import { setPageTitle } from "../../helpers/pageTitle";

// Public page behind https://wouaff.web.app/img/<id> — displays an image
// stored in RTDB (used when the link is opened directly, shared, etc.).
const ImageView = () => {
  const { id } = useParams();
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    setPageTitle("Image");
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
  }, [id]);

  return (
    <Container component="main" maxWidth="md" sx={{ py: 4 }}>
      {state.status === "loading" && (
        <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
          <CircularProgress />
        </Box>
      )}
      {state.status === "error" && (
        <Typography align="center" color="text.secondary" sx={{ py: 8 }}>
          Image not found.
        </Typography>
      )}
      {state.status === "ready" && (
        <Box
          component="img"
          src={state.url}
          alt="Shared image"
          width={state.width || undefined}
          height={state.height || undefined}
          sx={{
            display: "block",
            width: "100%",
            height: "auto",
            maxWidth: "100%",
            maxHeight: "80vh",
            objectFit: "contain",
            mx: "auto",
            borderRadius: 2,
            border: "1px solid",
            borderColor: "divider",
          }}
        />
      )}
    </Container>
  );
};

export default ImageView;
