import { Box } from "@mui/material";
import React, { useEffect, useState } from "react";
import QRCodeLib from "qrcode";

// Global's brand blue, used for the QR modules.
export const GLOBAL_QR_COLOR = "#1976d2";

export const makeGlobalQr = (value, width = 512) =>
  QRCodeLib.toDataURL(value, {
    width,
    margin: 2,
    // High correction so the centered logo never breaks scanning.
    errorCorrectionLevel: "H",
    color: { dark: GLOBAL_QR_COLOR, light: "#ffffff" },
  });

// Branded QR code: Global blue modules + the logo in the center.
const GlobalQrCode = ({ value, size = 260, alt = "QR code" }) => {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setSrc("");
      return undefined;
    }
    makeGlobalQr(value)
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc("");
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (!src) return null;

  return (
    <Box
      sx={{
        position: "relative",
        width: size,
        maxWidth: "100%",
        aspectRatio: "1 / 1",
        flexShrink: 0,
      }}
    >
      <Box
        component="img"
        src={src}
        alt={alt}
        sx={{
          display: "block",
          width: "100%",
          height: "100%",
          bgcolor: "#fff",
          borderRadius: 2,
          cornerShape: "squircle",
        }}
      />
      {/* Logo in the middle, on a white disc. */}
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <Box
          sx={{
            width: "22%",
            height: "22%",
            bgcolor: "#fff",
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 0 0 3px #fff",
          }}
        >
          <Box
            component="img"
            src={process.env.PUBLIC_URL + "/assets/images/logo.png"}
            alt=""
            sx={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        </Box>
      </Box>
    </Box>
  );
};

export default GlobalQrCode;
