import { Box, useTheme } from "@mui/material";
import React, { useLayoutEffect, useRef, useState } from "react";

// Reusable "inverted corner radius" (concave corner) shape.
//
// The outline is a real SVG path with quadratic Bézier curves, so the
// transition between the straight lines and the curve is perfectly smooth
// (no border-radius trick):
//
//   <ConcaveBorder corners={["top-right"]} radius={16} thickness={1}>
//     ...content...
//   </ConcaveBorder>
//
//   <ConcaveBorder corners={["top-right", "bottom-left"]} round={24} fill="#fff">
//     ...content...
//   </ConcaveBorder>
//
// Props
// - corners:   one or several of "top-left" | "top-right" | "bottom-right" | "bottom-left"
//              (these corners get the inverted/concave curve)
// - radius:    depth of the concave curve, in px
// - round:     normal (convex) radius for the other corners, in px
// - thickness: border thickness, in px (0 = no stroke)
// - color:     stroke color: CSS color or "divider" | "primary" | "text" | "paper"
// - fill:      fill the shape instead of (or in addition to) the stroke:
//              true -> background.paper, or a CSS color / theme token
// - sx:        extra styles for the container
//
// The path is rebuilt on resize, so the curve keeps its exact proportions
// whatever the size of the container.

const buildPath = (w, h, r, corners, round) => {
  const has = (c) => corners.includes(c);
  const cr = Math.max(0, Math.min(round, w / 2, h / 2));
  const cmds = [];

  // Start on the top edge.
  cmds.push(`M ${has("top-left") ? r : cr} 0`);

  // Top edge -> top-right
  if (has("top-right")) {
    cmds.push(`L ${w - r} 0`);
    cmds.push(`Q ${w - r} ${r} ${w} ${r}`);
  } else if (cr) {
    cmds.push(`L ${w - cr} 0`);
    cmds.push(`Q ${w} 0 ${w} ${cr}`);
  } else {
    cmds.push(`L ${w} 0`);
  }

  // Right edge -> bottom-right
  if (has("bottom-right")) {
    cmds.push(`L ${w} ${h - r}`);
    cmds.push(`Q ${w - r} ${h - r} ${w - r} ${h}`);
  } else if (cr) {
    cmds.push(`L ${w} ${h - cr}`);
    cmds.push(`Q ${w} ${h} ${w - cr} ${h}`);
  } else {
    cmds.push(`L ${w} ${h}`);
  }

  // Bottom edge -> bottom-left
  if (has("bottom-left")) {
    cmds.push(`L ${r} ${h}`);
    cmds.push(`Q ${r} ${h - r} 0 ${h - r}`);
  } else if (cr) {
    cmds.push(`L ${cr} ${h}`);
    cmds.push(`Q 0 ${h} 0 ${h - cr}`);
  } else {
    cmds.push(`L 0 ${h}`);
  }

  // Left edge -> top-left
  if (has("top-left")) {
    cmds.push(`L 0 ${r}`);
    cmds.push(`Q ${r} ${r} ${r} 0`);
  } else if (cr) {
    cmds.push(`L 0 ${cr}`);
    cmds.push(`Q 0 0 ${cr} 0`);
  } else {
    cmds.push("L 0 0");
  }

  cmds.push("Z");
  return cmds.join(" ");
};

const resolveColor = (theme, color) => {
  switch (color) {
    case "divider":
      return theme.palette.divider;
    case "primary":
      return theme.palette.primary.main;
    case "text":
      return theme.palette.text.primary;
    case "paper":
      return theme.palette.background.paper;
    default:
      return color || theme.palette.divider;
  }
};

const ConcaveBorder = ({
  children,
  corners = ["top-right"],
  radius = 16,
  round = 0,
  thickness = 1,
  color = "divider",
  fill = false,
  sx,
  ...rest
}) => {
  const theme = useTheme();
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () =>
      setSize({ w: el.offsetWidth || 0, h: el.offsetHeight || 0 });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const list = Array.isArray(corners) ? corners : [corners];
  const inset = thickness / 2;
  const w = Math.max(0, size.w - thickness);
  const h = Math.max(0, size.h - thickness);
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const d = w > 0 && h > 0 ? buildPath(w, h, r, list, round) : "";
  const fillColor = fill
    ? resolveColor(theme, fill === true ? "paper" : fill)
    : "none";

  return (
    <Box ref={ref} sx={{ position: "relative", ...sx }} {...rest}>
      <Box
        component="svg"
        aria-hidden
        width="100%"
        height="100%"
        viewBox={`0 0 ${Math.max(1, size.w)} ${Math.max(1, size.h)}`}
        preserveAspectRatio="none"
        sx={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          overflow: "visible",
        }}
      >
        <g transform={`translate(${inset} ${inset})`}>
          <path
            d={d}
            fill={fillColor}
            stroke={thickness > 0 ? resolveColor(theme, color) : "none"}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </Box>
      <Box sx={{ position: "relative", zIndex: 1 }}>{children}</Box>
    </Box>
  );
};

export default ConcaveBorder;
