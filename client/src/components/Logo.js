import { Typography } from "@mui/material";
import React from "react";

const Logo = ({ height = 40, onClick, style = {}, textStyle = {} }) => (
  <span
    onClick={onClick}
    role={onClick ? "button" : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={
      onClick
        ? (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onClick(e);
            }
          }
        : undefined
    }
    aria-label={onClick ? "Colibri home" : undefined}
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: Math.max(6, height * 0.22),
      cursor: onClick ? "pointer" : "default",
      ...style,
    }}
  >
    <img
      src={process.env.PUBLIC_URL + "/logo.png"}
      alt="Colibri"
      style={{ height, width: "auto", display: "block" }}
    />
    <Typography
      component="span"
      sx={{
        fontFamily: '"Unbounded", sans-serif',
        fontWeight: 700,
        fontSize: height * 0.48,
        lineHeight: 1,
        color: "primary.main",
        userSelect: "none",
        ...textStyle,
      }}
    >
      Colibri
    </Typography>
  </span>
);

export default Logo;
