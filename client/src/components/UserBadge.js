import { Tooltip, Typography } from "@mui/material";
import React, { useState } from "react";
import Verified from "@mui/icons-material/Verified";

const UserBadge = ({ badge, size = 20 }) => {
  const [imgError, setImgError] = useState(false);

  if (!badge) return null;

  const label = badge.certified
    ? badge.description || "Certified account"
    : badge.description
    ? `${badge.name} — ${badge.description}`
    : badge.name;

  if (badge.certified) {
    const color = badge.tier === "verified" ? "#f5c518" : "#1d9bf0";
    return (
      <Tooltip title={label} arrow>
        <span style={{ display: "inline-flex", lineHeight: 0 }}>
          <Verified sx={{ fontSize: size, color }} />
        </span>
      </Tooltip>
    );
  }

  return (
    <Tooltip title={label} arrow>
      {badge.iconUrl && !imgError ? (
        <img
          src={badge.iconUrl}
          alt={badge.name}
          title={badge.name}
          style={{ height: size, width: size, objectFit: "contain" }}
          onError={() => setImgError(true)}
        />
      ) : (
        <Typography
          component="span"
          variant="caption"
          sx={{
            border: "1px solid",
            borderColor: badge.vip ? "#d4af37" : "primary.main",
            borderRadius: 1,
            px: 0.5,
            color: badge.vip ? "#d4af37" : "primary.main",
            fontWeight: 700,
            letterSpacing: badge.vip ? 0.5 : 0,
            lineHeight: 1.4,
          }}
        >
          {badge.name}
        </Typography>
      )}
    </Tooltip>
  );
};

export default UserBadge;
