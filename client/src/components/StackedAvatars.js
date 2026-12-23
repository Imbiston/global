import { Box } from "@mui/material";
import React from "react";
import UserAvatar from "./UserAvatar";

// Overlapping circular avatars used by grouped notifications.
// - usernames: ordered from the most recent action to the oldest.
// - Shows every avatar up to `max`, then a "+N" circle for the rest.
// - Missing pictures fall back to the default avatar (handled by UserAvatar).
const StackedAvatars = ({ usernames = [], size = 34, max = 5 }) => {
  const list = (usernames || []).filter(Boolean);
  if (!list.length) return null;

  const shown = list.slice(0, max);
  const extra = list.length - shown.length;
  // Tighter overlap when there are many avatars, so it stays compact.
  const overlap = size * (list.length > 4 ? 0.38 : 0.3);
  // No border, no shadow: only the profile images.
  const ringSx = {};

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        flexShrink: 0,
        maxWidth: "100%",
      }}
    >
      {shown.map((name, i) => (
        <Box
          key={name + i}
          sx={{
            ...ringSx,
            ml: i === 0 ? 0 : `-${overlap}px`,
            // Most recent avatar on top.
            zIndex: list.length - i,
            position: "relative",
            display: "inline-flex",
            borderRadius: "50%",
            lineHeight: 0,
            bgcolor: "background.paper",
          }}
        >
          <UserAvatar username={name} width={size} height={size} />
        </Box>
      ))}
      {extra > 0 && (
        <Box
          sx={{
            ...ringSx,
            ml: `-${overlap}px`,
            zIndex: 0,
            position: "relative",
            width: size,
            height: size,
            borderRadius: "50%",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: Math.round(size * 0.32),
            fontWeight: 800,
            color: "text.secondary",
            bgcolor: "action.hover",
            flexShrink: 0,
          }}
        >
          +{extra}
        </Box>
      )}
    </Box>
  );
};

export default StackedAvatars;
