import React from "react";
import { Box } from "@mui/material";
import { LinkEmbed } from "./Markdown";

const URL_RE = /https?:\/\/[^\s<>"']+/g;
const BARE_URL_RE = /^https?:\/\/\S+$/;

// Renders message text: URLs become clickable links, and a line that is
// only a URL becomes a rich embed card (post / profile / page / external).
const MessageContent = ({ text }) => {
  const lines = String(text || "").split("\n");

  const renderInline = (line) => {
    const urls = line.match(URL_RE) || [];
    if (!urls.length) return line;
    const parts = line.split(URL_RE);
    const out = [];
    parts.forEach((part, i) => {
      if (part) out.push(part);
      if (urls[i]) {
        out.push(
          <a
            key={`u${i}`}
            href={urls[i]}
            target="_blank"
            rel="nofollow ugc noopener noreferrer"
            style={{ color: "inherit", textDecoration: "underline" }}
          >
            {urls[i]}
          </a>
        );
      }
    });
    return out;
  };

  return (
    <>
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (BARE_URL_RE.test(trimmed)) {
          return (
            <Box key={i} sx={{ my: 0.5 }}>
              <LinkEmbed href={trimmed} />
            </Box>
          );
        }
        return (
          <Box key={i} component="div">
            {renderInline(line) || "\u00a0"}
          </Box>
        );
      })}
    </>
  );
};

export default MessageContent;
