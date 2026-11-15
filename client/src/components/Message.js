import {
  Box,
  Card,
  IconButton,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import React, { useRef, useState } from "react";
import Check from "@mui/icons-material/Check";
import Close from "@mui/icons-material/Close";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Edit from "@mui/icons-material/Edit";
import MsIcon from "./MsIcon";
import Reply from "@mui/icons-material/Reply";
import UserAvatar from "./UserAvatar";
import HorizontalStack from "./util/HorizontalStack";
import CertRequestCard from "./CertRequestCard";
import CertBoardCard from "./CertBoardCard";
import MessageContent from "./MessageContent";

const Message = (props) => {
  const username = props.conservant.username;
  const message = props.message;
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);

  // Message actions (reply/edit/delete) stay hidden until revealed:
  // mouse hover on desktop, long-press on touch devices.
  const [revealed, setRevealed] = useState(false);
  const pressTimer = useRef(null);
  const canHover =
    typeof window !== "undefined" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const startPress = () => {
    if (canHover) return;
    pressTimer.current = setTimeout(() => {
      setRevealed(true);
      if (navigator.vibrate) navigator.vibrate(10);
    }, 450);
  };
  const cancelPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  const isOwn = message.direction === "from";
  const canEdit = isOwn && message.id;

  let styles = {};
  if (message.direction === "to") {
    styles = {
      justifyContent: "flex-start",
    };
  } else if (message.direction === "from") {
    styles = {
      messageColor: theme.palette.grey["100"],
      justifyContent: "flex-end",
    };
  }

  const handleSaveEdit = async () => {
    const text = draft.trim();
    if (text && text !== message.content) {
      await props.onEdit(message, text);
    }
    setEditing(false);
  };

  const sentAt = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const actionsBox = (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        opacity: revealed ? 1 : 0,
        visibility: revealed ? "visible" : "hidden",
        pointerEvents: revealed ? "auto" : "none",
        transition: "opacity 0.15s ease",
        flexShrink: 0,
      }}
    >
      {message.id && props.onReply && (
        <IconButton
          size="small"
          onClick={() => props.onReply(message)}
          aria-label="Reply to message"
        >
          <Reply sx={{ fontSize: 14 }} />
        </IconButton>
      )}
      {canEdit && (
        <>
          <IconButton
            size="small"
            onClick={() => {
              setDraft(message.content);
              setEditing(true);
            }}
            aria-label="Edit message"
          >
            <Edit sx={{ fontSize: 14 }} />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => props.onDelete(message)}
            aria-label="Delete message"
          >
            <DeleteOutline
              sx={{ fontSize: 14, color: theme.palette.error.main }}
            />
          </IconButton>
        </>
      )}
    </Box>
  );

  return (
    <HorizontalStack
      sx={{ paddingY: 1, width: "100%" }}
      spacing={1}
      justifyContent={styles.justifyContent}
      alignItems="flex-end"
      onMouseEnter={canHover ? () => setRevealed(true) : undefined}
      onMouseLeave={canHover ? () => setRevealed(false) : undefined}
      onTouchStart={startPress}
      onTouchEnd={cancelPress}
      onTouchMove={cancelPress}
      onTouchCancel={cancelPress}
      onClick={!canHover && revealed ? () => setRevealed(false) : undefined}
    >
      {isOwn && actionsBox}
      {message.direction === "to" && (
        <UserAvatar username={username} height={30} width={30} />
      )}

      <Card
        onContextMenu={(e) => e.preventDefault()}
        onCopy={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        sx={{
          borderRadius: "25px",
          backgroundColor: styles.messageColor,
          borderWidth: "1px",
          paddingY: "12px",
          maxWidth: "70%",
          paddingX: 2,
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          "& *": { userSelect: "none", WebkitUserSelect: "none" },
        }}
      >
        {message.replyTo && (
          <Box
            sx={{
              borderLeft: "3px solid",
              borderColor: "primary.main",
              pl: 1,
              mb: 0.5,
              opacity: 0.75,
            }}
          >
            <Typography variant="caption" color="primary.main">
              Replying to @{message.replyTo.pseudo || message.replyTo.from}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
              }}
            >
              {message.replyTo.text}
            </Typography>
          </Box>
        )}

        {message.certRequest && (
          <CertRequestCard certRequest={message.certRequest} />
        )}
        {message.certBoard && <CertBoardCard />}

        {editing ? (
          <HorizontalStack spacing={1} alignItems="center">
            <TextField
              size="small"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") handleSaveEdit();
                if (e.key === "Escape") setEditing(false);
              }}
              autoFocus
            />
            <IconButton size="small" onClick={handleSaveEdit}>
              <Check sx={{ color: theme.palette.primary.main }} />
            </IconButton>
            <IconButton
              size="small"
              onClick={() => {
                setDraft(message.content);
                setEditing(false);
              }}
              aria-label="Cancel edit"
            >
              <Close />
            </IconButton>
          </HorizontalStack>
        ) : (
          <Typography component="div" sx={{ whiteSpace: "pre-wrap" }}>
            <MessageContent text={message.content} />
            {message.edited && (
              <Typography
                component="span"
                variant="caption"
                color="text.secondary"
              >
                {" "}
                (edited)
              </Typography>
            )}
          </Typography>
        )}

        {!editing && (
          <Box
            sx={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: 0.5,
              mt: 0.5,
            }}
          >
            {sentAt && (
              <Typography variant="caption" color="text.secondary">
                {sentAt}
              </Typography>
            )}
            {isOwn &&
              (props.status === "read" ? (
                <MsIcon
                  name="done_all"
                  size={15}
                  color={theme.palette.primary.main}
                />
              ) : props.status === "delivered" ? (
                <MsIcon
                  name="done_all"
                  size={15}
                  color={theme.palette.text.secondary}
                />
              ) : (
                <MsIcon
                  name="done"
                  size={15}
                  color={theme.palette.text.secondary}
                />
              ))}
          </Box>
        )}
      </Card>
      {!isOwn && actionsBox}
    </HorizontalStack>
  );
};

export default Message;
