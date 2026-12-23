import { Tooltip, Typography } from "@mui/material";
import React, { useState } from "react";
import { SealCheck as Verified } from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";

const UserBadge = ({ badge, size = 22 }) => {
  const [imgError, setImgError] = useState(false);
  const { t } = useI18n();

  if (!badge) return null;

  const label = badge.certified
    ? badge.description || t("userBadge.certifiedAccount")
    : badge.description
    ? `${badge.name} — ${badge.description}`
    : badge.name;

  if (badge.certified) {
    const color = badge.tier === "verified" ? "#f5c518" : "#1976d2";
    return (
      <Tooltip title={label} arrow>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "1em",
            height: "1em",
            lineHeight: 0,
            verticalAlign: "middle",
            flexShrink: 0,
          }}
        >
          <Verified
            size={size + 2}
            color={color}
            weight="fill"
            style={{ display: "block" }}
          />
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
            borderColor: badge.vip ? "#f5c518" : "primary.main",
            borderRadius: 2,
            cornerShape: "squircle",
            px: 0.5,
            color: badge.vip ? "#f5c518" : "primary.main",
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
