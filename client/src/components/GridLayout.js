import { Box, useMediaQuery, useTheme } from "@mui/material";
import React from "react";
import LeftNav from "./LeftNav";
import BottomNav from "./BottomNav";

// X-inspired spatial organization (placement only, not a graphic copy):
// a centered, max-width shell with three columns
//   left navigation | center feed (stable width) | right panel
// The values are reasonable approximations, not pixel-perfect X metrics.
const SHELL_MAX_WIDTH = 1280;
const CENTER_MAX_WIDTH = 600;
const CENTER_WIDTH_LG = 600;
const RIGHT_WIDTH = 320;
const RIGHT_MAX_WIDTH = 320;

const GridLayout = (props) => {
  const { left, right, compactNav = false, flush = false, wide = false } =
    props;
  const theme = useTheme();
  const isLarge = useMediaQuery(theme.breakpoints.up("lg"));
  const isMedium = useMediaQuery(theme.breakpoints.up("md"));
  const navWidth = compactNav ? 80 : 320;

  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "center",
        width: "100%",
        pb: { xs: "calc(64px + env(safe-area-inset-bottom, 0px))", lg: 0 },
        ...(flush
          ? {
              height: "100dvh",
              "@supports not (height: 100dvh)": { height: "100vh" },
              overflow: "hidden",
            }
          : {}),
      }}
    >
      <Box
        sx={{
          display: "flex",
          width: "100%",
          maxWidth: SHELL_MAX_WIDTH,
          mx: "auto",
          alignItems: flush ? "stretch" : "flex-start",
          ...(flush ? { height: "100%" } : {}),
        }}
      >
        {isLarge && (
          <Box
            sx={{
              width: navWidth,
              flexShrink: 0,
              position: "sticky",
              top: 0,
              alignSelf: "flex-start",
              height: "100vh",
              overflowY: "auto",
              bgcolor: "background.default",
              zIndex: 10,
              ...(compactNav ? { animation: "nav-collapse 0.28s ease" } : {}),
            }}
          >
            <LeftNav compact={compactNav} />
          </Box>
        )}

        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: "flex",
            justifyContent: flush ? "flex-start" : "center",
            alignItems: flush ? "stretch" : "flex-start",
            // The two vertical separators must reach the top and the bottom
            // of the page, even when the content is short.
            ...(flush
              ? { height: "100%", overflow: "hidden" }
              : { minHeight: "100dvh" }),
          }}
        >
          {isLarge && (
            <Box
              aria-hidden="true"
              sx={{
                display: { xs: "none", lg: "block" },
                width: "1px",
                alignSelf: "stretch",
                minHeight: "100dvh",
                bgcolor: "divider",
                flexShrink: 0,
              }}
            />
          )}

          <Box
            sx={{
              flex: flush || wide ? 1 : { xs: 1, lg: "1 1 0" },
              minWidth: 0,
              minHeight: 0,
              maxWidth: flush || wide ? "none" : CENTER_MAX_WIDTH,
              width: "100%",
            }}
          >
            {left}
          </Box>

          {right && (
            <Box
              aria-hidden="true"
              sx={{
                display: { xs: "none", md: "block" },
                width: "1px",
                alignSelf: "stretch",
                minHeight: "100dvh",
                bgcolor: "divider",
                flexShrink: 0,
              }}
            />
          )}

          {right && (
            <Box
              className="right-rail"
              sx={{
                display: { xs: "none", md: "block" },
                width: RIGHT_WIDTH,
                maxWidth: RIGHT_MAX_WIDTH,
                flex: "0 0 auto",
                minWidth: 0,
                flexShrink: 0,
                // The rail spans the whole feed height so the search bar can
                // stay pinned while the cards scroll away with the page
                // (one single scrollbar, the page's).
                alignSelf: "stretch",
                pl: 2.5,
                pr: 1,
                pt: 0,
                pb: 1,
                // Right column exception: detached, rounded cards.
                "& .MuiCard-root:not(.search-suggestions)": {
                  borderRadius: "16px",
                  backgroundColor: "action.hover",
                },
                "& .MuiPaper-root": { borderRadius: "16px" },
              }}
            >
              {right}
            </Box>
          )}
        </Box>
      </Box>
      <BottomNav />
    </Box>
  );
};

export default GridLayout;
