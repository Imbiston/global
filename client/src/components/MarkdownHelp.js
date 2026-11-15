import {
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useState } from "react";
import Article from "@mui/icons-material/Article";
import Close from "@mui/icons-material/Close";
import Image from "@mui/icons-material/Image";
import Markdown from "./Markdown";
import HorizontalStack from "./util/HorizontalStack";

const EXAMPLES = [
  { syntax: "**bold**", preview: "**bold**" },
  { syntax: "*italic*", preview: "*italic*" },
  { syntax: "## Heading", preview: "## Heading" },
  { syntax: "- item\n- item", preview: "- item\n- item" },
  { syntax: "> quote", preview: "> quote" },
  { syntax: "`code`", preview: "`code`" },
  { syntax: "[text](https://example.com)", preview: "[text](https://example.com)" },
  { syntax: "@username", preview: "@username" },
  {
    syntax: "![alt](https://image-url)",
    preview: "![preview](https://picsum.photos/seed/mdhelp/160/80)",
  },
];

const MarkdownHelp = () => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Link
        component="button"
        type="button"
        onClick={() => setOpen(true)}
        sx={{
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: 0.5,
        }}
      >
        <Article sx={{ fontSize: 16 }} />
        Markdown Help
      </Link>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { borderRadius: 3 } }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <HorizontalStack justifyContent="space-between" alignItems="center">
            <HorizontalStack spacing={1} alignItems="center">
              <Article sx={{ fontSize: 22 }} />
              <Box>
                <Typography variant="h6" component="div">
                  Markdown Help
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Format your posts and comments
                </Typography>
              </Box>
            </HorizontalStack>
            <IconButton
              size="small"
              onClick={() => setOpen(false)}
              aria-label="Close help"
            >
              <Close />
            </IconButton>
          </HorizontalStack>
        </DialogTitle>
        <DialogContent dividers sx={{ pt: 2 }}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              gap: 1.5,
            }}
          >
            {EXAMPLES.map(({ syntax, preview }) => (
              <Box
                key={syntax}
                sx={{
                  border: "1px solid",
                  borderColor: "grey.200",
                  borderRadius: 2,
                  p: 1.5,
                  display: "flex",
                  flexDirection: "column",
                  gap: 1,
                }}
              >
                <Box
                  component="code"
                  sx={{
                    fontFamily: "monospace",
                    fontSize: "0.8rem",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    bgcolor: "grey.100",
                    borderRadius: 1,
                    px: 1,
                    py: 0.5,
                    alignSelf: "flex-start",
                  }}
                >
                  {syntax}
                </Box>
                <Box
                  sx={{
                    borderTop: "1px dashed",
                    borderColor: "grey.200",
                    pt: 1,
                    minHeight: 24,
                  }}
                >
                  <Markdown content={preview} />
                </Box>
              </Box>
            ))}
          </Box>

          <HorizontalStack spacing={1} alignItems="center" sx={{ mt: 2 }}>
            <Image sx={{ fontSize: 16 }} />
            <Typography variant="caption" color="text.secondary">
              Tip: paste an image URL alone on a line, or use the image / GIF
              buttons to insert one automatically.
            </Typography>
          </HorizontalStack>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default MarkdownHelp;
