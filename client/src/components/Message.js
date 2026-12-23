import {
  Box,
  Card,
  IconButton,
  Stack,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import React, { useRef, useState } from "react";
import {
  Check,
  X as Close,
  Trash as DeleteOutline,
  PencilSimple as Edit,
  ArrowBendUpLeft as Reply,
  Smiley,
} from "@phosphor-icons/react";
import MsIcon from "./MsIcon";
import UserAvatar from "./UserAvatar";
import HorizontalStack from "./util/HorizontalStack";
import CertRequestCard from "./CertRequestCard";
import CertBoardCard from "./CertBoardCard";
import MessageContent from "./MessageContent";
import { useI18n } from "../helpers/i18n";

const REACTION_CHOICES = ["❤️", "👍", "😂", "😮", "😢"];

const aggregateReactions = (reactions) => {
  const counts = {};
  Object.values(reactions || {}).forEach((emoji) => {
    if (emoji) counts[emoji] = (counts[emoji] || 0) + 1;
  });
  return Object.entries(counts);
};

const Message = (props) => {
  const username = props.conservant.username;
  const message = props.message;
  const theme = useTheme();
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [pickerOpen, setPickerOpen] = useState(false);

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
      messageColor: theme.palette.action.hover,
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
  const reactionEntries = aggregateReactions(props.reactions);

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
          aria-label={t("chat.reply")}
        >
          <Reply size={14} />
        </IconButton>
      )}
      {message.id && props.onReact && (
        <IconButton
          size="small"
          onClick={() => setPickerOpen((value) => !value)}
          aria-label={t("chat.react")}
        >
          <Smiley size={14} />
        </IconButton>
      )}
      {pickerOpen && props.onReact && (
        <Box
          component="span"
          sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}
        >
          {REACTION_CHOICES.map((emoji) => (
            <IconButton
              key={emoji}
              size="small"
              sx={{ fontSize: 14, p: 0.25, lineHeight: 1 }}
              onClick={() => {
                props.onReact(emoji);
                setPickerOpen(false);
              }}
            >
              {emoji}
            </IconButton>
          ))}
        </Box>
      )}
      {canEdit && (
        <>
          <IconButton
            size="small"
            onClick={() => {
              setDraft(message.content);
              setEditing(true);
            }}
            aria-label={t("chat.edit")}
          >
            <Edit size={14} />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => props.onDelete(message)}
            aria-label={t("chat.delete")}
          >
            <DeleteOutline
              size={14}
              color={theme.palette.error.main}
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
      {actionsBox}
      {message.direction === "to" && (
        <UserAvatar username={username} height={30} width={30} />
      )}

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: isOwn ? "flex-end" : "flex-start",
          minWidth: 0,
          maxWidth: "100%",
          width: "100%",
          mt: props.grouped ? "-30px" : 1,
        }}
      >
      <Card
        onContextMenu={(e) => e.preventDefault()}
        onCopy={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        sx={{
          borderRadius: 2,
          cornerShape: "squircle",
          maxWidth: "100%",
          width: "fit-content",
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
              {t("chat.replyingTo", {
                username: message.replyTo.pseudo || message.replyTo.from,
              })}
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

        {/* Official cards only inside the real @Global bot chat. */}
        {props.showCertCards && message.certRequest && (
          <CertRequestCard certRequest={message.certRequest} />
        )}
        {props.showCertCards && message.certBoard && <CertBoardCard />}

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
              <Check size={24} color={theme.palette.primary.main} />
            </IconButton>
            <IconButton
              size="small"
              onClick={() => {
                setDraft(message.content);
                setEditing(false);
              }}
              aria-label={t("chat.cancelEdit")}
            >
              <Close size={24} />
            </IconButton>
          </HorizontalStack>
        ) : (
          <Typography
            component="div"
            sx={{
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              overflowWrap: "anywhere",
            }}
          >
            <MessageContent text={message.content} />
            {message.edited && (
              <Typography
                component="span"
                variant="caption"
                color="text.secondary"
              >
                {" "}
                {t("chat.edited")}
              </Typography>
            )}
          </Typography>
        )}

      </Card>
        {reactionEntries.length > 0 && (
          <Stack
            direction="row"
            spacing={0.5}
            sx={{
              mt: 0.5,
              flexWrap: "wrap",
              justifyContent: isOwn ? "flex-end" : "flex-start",
            }}
          >
            {reactionEntries.map(([emoji, count]) => (
              <Box
                key={emoji}
                onClick={() =>
                  props.onReact &&
                  props.onReact(props.myReaction === emoji ? null : emoji)
                }
                sx={{
                  cursor: "pointer",
                  fontSize: 12,
                  px: 0.75,
                  py: 0.1,
                  borderRadius: "999px",
                  bgcolor:
                    props.myReaction === emoji
                      ? "primary.main"
                      : "action.hover",
                  color:
                    props.myReaction === emoji ? "#fff" : "text.secondary",
                }}
              >
                {emoji}
                {count > 1 ? " " + count : ""}
              </Box>
            ))}
          </Stack>
        )}
        {!editing && props.showTime !== false && (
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
      </Box>
    </HorizontalStack>
  );
};

export default Message;
