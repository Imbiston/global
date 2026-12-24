import { Box, Stack, Typography } from "@mui/material";
import React, { useMemo } from "react";
import { useI18n } from "../helpers/i18n";
import "../assets/styles/authBrandPanel.css";

const rand = (min, max) => min + Math.random() * (max - min);

// Random logos on every reload: one per grid cell (with jitter) so they stay
// spread out, with random size, angle, opacity and drift direction.
const createLogos = (count = 16) => {
  const cols = 4;
  const rows = Math.ceil(count / cols);
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) cells.push([c, r]);
  }
  // Shuffle the cells so the biggest logos are not always in the same spots.
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells.slice(0, count).map(([c, r]) => ({
    top: `${(r / rows) * 100 + rand(-7, 7)}%`,
    left: `${(c / cols) * 100 + rand(-7, 7)}%`,
    // Many small logos, a few big ones.
    size: Math.round(26 + Math.pow(Math.random(), 1.6) * 130),
    rotate: Math.round(rand(-45, 45)),
    opacity: rand(0.14, 0.26),
    dx: Math.round(rand(-70, 70)),
    dy: Math.round(rand(-60, 60)),
    dr: Math.round(rand(-10, 10)),
    delay: -Math.round(rand(0, 24)),
  }));
};

// Logo fetched from the live site URL, with the bundled copy as a fallback
// so the panel never shows a broken/empty logo.
const LOGO_URL = "https://glo-bal.vercel.app/assets/images/global-avatar.png";
const LOCAL_LOGO = process.env.PUBLIC_URL + "/assets/images/global-avatar.png";
const handleLogoError = (event) => {
  const img = event.currentTarget;
  if (img.dataset.fallback) return;
  img.dataset.fallback = "1";
  img.src = LOCAL_LOGO;
};
const RADIUS = 26; // panel radius
const BORDER = 6; // outline thickness
const NOTCH_H = 40; // signature height
const NOTCH_W = 148; // signature width

// Corner piece with a concave (inverted) radius, as in the reference.
const cornerSx = (extra) => {
  const mask = `radial-gradient(circle at center, transparent ${
    NOTCH_H / 2 + 1
  }px, #000 ${NOTCH_H / 2 + 1}px)`;
  return {
    position: "absolute",
    width: NOTCH_H,
    height: NOTCH_H,
    bgcolor: "background.default",
    borderRadius: "50% 0 50% 50%",
    WebkitMask: mask,
    mask,
    zIndex: 3,
    ...extra,
  };
};

// Right half of the login / signup pages: blue brand panel with the
// official post embed, an outline in the page colour and the Global
// signature set in a notch of the top border (same system as the reference).
const AuthBrandPanel = () => {
  const { t } = useI18n();
  // Generated once per mount: stable while displayed, different on reload.
  const logos = useMemo(() => createLogos(), []);

  return (
    <Box
      sx={{
        flex: 1,
        display: { xs: "none", md: "flex" },
        position: "relative",
        m: 4,
        color: "#fff",
      }}
    >
      {/* Surface: blue panel with the outline drawn around it */}
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          borderRadius: `${RADIUS}px`,
          cornerShape: "squircle",
          overflow: "hidden",
          bgcolor: "primary.main",
          boxShadow: (theme) =>
            `0 10px 12px -8px rgba(0,0,0,0.5), 0 0 0 ${BORDER}px ${theme.palette.background.default}`,
        }}
      >
        {logos.map((logo, i) => (
          <Box
            key={i}
            aria-hidden
            component="img"
            src={LOGO_URL}
            alt=""
            onError={handleLogoError}
            className="drift-logo"
            sx={{
              position: "absolute",
              top: logo.top,
              left: logo.left,
              width: logo.size,
              height: logo.size,
              objectFit: "contain",
              opacity: logo.opacity,
              transform: `rotate(${logo.rotate}deg)`,
              // Drift direction/amplitude, different for each logo.
              "--rot": `${logo.rotate}deg`,
              "--dx": `${logo.dx}px`,
              "--dy": `${logo.dy}px`,
              "--dr": `${logo.dr}deg`,
              // The bigger the logo, the slower it moves.
              animationDuration: `${5 + (logo.size / 220) * 16}s`,
              // Negative delay: every logo starts at a different point.
              animationDelay: `${logo.delay}s`,
              filter: "brightness(0) invert(1)",
              userSelect: "none",
              pointerEvents: "none",
            }}
          />
        ))}

        <Stack
          spacing={2.5}
          alignItems="center"
          justifyContent="center"
          sx={{
            position: "relative",
            zIndex: 1,
            textAlign: "center",
            width: "100%",
            height: "100%",
            p: { xs: 2, md: 3 },
          }}
        >
          {/* Global's official post embed */}
          <Box
            component="iframe"
            src="https://glo-bal.vercel.app/embed/p/-P9OSGinhxGSslkkofI8?theme=auto&v=2"
            loading="lazy"
            scrolling="no"
            title={t("embed.globalPost")}
            sx={{
              border: 0,
              width: "100%",
              maxWidth: 440,
              height: { xs: 170, sm: 190, md: 210 },
              colorScheme: "normal",
              borderRadius: "16px",
              cornerShape: "squircle",
            }}
          />
        </Stack>
      </Box>

      {/* Signature notch, outside the clipped surface so it merges with
          the outline without any stray pixel. */}
      <Box
        sx={{
          position: "absolute",
          top: -BORDER,
          right: -BORDER,
          width: NOTCH_W,
          height: NOTCH_H,
          bgcolor: "background.default",
          // Matches the outside edge of the outline.
          borderTopRightRadius: `${RADIUS + BORDER}px`,
          borderBottomLeftRadius: `${RADIUS}px`,
          cornerShape: "squircle",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 0.75,
          zIndex: 4,
        }}
      >
        <Box
          component="img"
          src={LOGO_URL}
          alt=""
          onError={handleLogoError}
          sx={{ width: 27, height: 27, objectFit: "contain" }}
        />
        <Typography
          sx={{
            color: "text.primary",
            fontFamily: '"Lexend", sans-serif',
            fontWeight: 800,
            fontSize: 18,
            lineHeight: 1,
          }}
        >
          Global
        </Typography>
      </Box>

      {/* Concave corners on each side of the notch */}
      <Box sx={cornerSx({ top: -BORDER, right: NOTCH_W - BORDER })} />
      <Box sx={cornerSx({ top: NOTCH_H - BORDER, right: -BORDER })} />
    </Box>
  );
};

export default AuthBrandPanel;
