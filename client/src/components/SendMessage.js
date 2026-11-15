import {
  Box,
  Button,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import Close from "@mui/icons-material/Close";
import HorizontalStack from "./util/HorizontalStack";

// Unsent drafts are kept per conversation (module-level so they survive
// conversation switches and Messages remounts), cleared on send.
const drafts = new Map();

const SendMessage = (props) => {
  const draftKey = props.draftKey || "default";
  const [content, setContent] = useState(() => drafts.get(draftKey) || "");

  // Switching conversation -> load that conversation's draft
  useEffect(() => {
    setContent(drafts.get(draftKey) || "");
  }, [draftKey]);

  const updateContent = (value) => {
    setContent(value);
    if (value) {
      drafts.set(draftKey, value);
    } else {
      drafts.delete(draftKey);
    }
  };

  const handleSendMessage = () => {
    props.onSendMessage(content);
    drafts.delete(draftKey);
    setContent("");
  };

  return (
    <Box sx={{ position: "relative", m: 2 }}>
      {props.replyTo && (
        <Box
          sx={{
            position: "absolute",
            bottom: "100%",
            left: 0,
            right: 0,
            mb: 0.5,
            zIndex: 2,
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 1,
            px: 1.5,
            py: 0.75,
          }}
        >
          <HorizontalStack
            justifyContent="space-between"
            alignItems="center"
            spacing={1}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="caption" color="primary.main">
                Replying to @{props.replyTo.sender.username}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  display: "-webkit-box",
                  WebkitLineClamp: 1,
                  WebkitBoxOrient: "vertical",
                }}
              >
                {props.replyTo.content}
              </Typography>
            </Box>
            <IconButton
              size="small"
              onClick={props.onCancelReply}
              aria-label="Cancel reply"
            >
              <Close />
            </IconButton>
          </HorizontalStack>
        </Box>
      )}
      {props.notice && (
        <Typography variant="caption" color="text.secondary" sx={{ px: 1, pb: 0.5 }}>
          {props.notice}
        </Typography>
      )}
      <HorizontalStack>
        <TextField
          onChange={(e) => {
            updateContent(e.target.value);
            props.onTyping && props.onTyping();
          }}
          label="Send a message..."
          fullWidth
          value={content}
          autoComplete="off"
          size="small"
          disabled={props.disabled}
          onKeyPress={(e) => {
            if (e.key === "Enter" && content.length > 0 && !props.disabled) {
              handleSendMessage();
            }
          }}
        />

        <Button
          onClick={handleSendMessage}
          disabled={content.length === 0 || props.disabled}
        >
          Send
        </Button>
      </HorizontalStack>
    </Box>
  );
};

export default SendMessage;
