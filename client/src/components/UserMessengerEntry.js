import {
  Badge,
  ListItemAvatar,
  ListItemIcon,
  Menu,
  MenuItem,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useState } from "react";
import { ChatCircle, Lock, Trash } from "@phosphor-icons/react";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import { useI18n } from "../helpers/i18n";
import moment from "moment";

// Short, readable preview of the last message: never raw HTML, broken
// markdown or technical data.
const previewOf = (lastMessage, t) => {
  if (!lastMessage) return "";
  if (typeof lastMessage === "object") return t("messengerList.encrypted");
  let text = String(lastMessage);
  // Images / GIFs -> short label.
  text = text.replace(/!\[[^\]]*\]\(([^)]*)\)/g, (match, url) =>
    /\.gif(\?|$)/i.test(url) ? t("messengerList.gif") : t("messengerList.image")
  );
  // Markdown links -> their text.
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  // Bare URLs -> domain only.
  text = text.replace(/https?:\/\/([^\s/]+)\S*/g, "$1");
  // Remaining markdown noise.
  text = text.replace(/[#*_`>~|]/g, " ");
  return text.replace(/\s+/g, " ").trim();
};

// Compact time on the right of the row (hour today, day this week, date after).
const timeLabel = (timestamp) => {
  if (!timestamp) return "";
  const value = moment(timestamp);
  if (!value.isValid()) return "";
  if (value.isSame(moment(), "day")) return value.format("HH:mm");
  if (value.isSame(moment(), "week")) return value.format("ddd");
  return value.format("DD/MM/YY");
};

const UserMessengerEntry = (props) => {
  const { t } = useI18n();
  const recipient = props.conversation.recipient;
  const username = recipient.username;
  const [menuPos, setMenuPos] = useState(null);
  const selected =
    props.conservant && props.conservant.username === recipient.username;
  const unread = props.conversation.unread || 0;

  const handleClick = () => {
    props.setConservant(recipient);
  };

  const handleClose = (e) => {
    e.stopPropagation();
    props.onClose && props.onClose(props.conversation);
  };

  const lastMessage = props.conversation.lastMessage;
  const showActivity = !(
    recipient.privacy && recipient.privacy.showActivity === false
  );
  const online = showActivity && recipient.status === "online";
  const privateProfile =
    recipient.isPrivate || (recipient.privacy && recipient.privacy.privateProfile);
  const preview = previewOf(lastMessage, t);

  let statusText;
  if (props.typing) {
    statusText = `${props.typing} ${t("messages.isTyping")}`;
  } else if (unread > 0) {
    statusText =
      unread === 1
        ? t("messengerList.newMessage")
        : t("messengerList.newMessages", { count: unread });
  } else if (preview) {
    statusText = preview;
  } else if (online) {
    statusText = t("messengerList.online");
  } else if (showActivity && recipient.lastSeen) {
    statusText = t("messengerList.lastSeen", {
      time: moment(recipient.lastSeen).fromNow(),
    });
  } else {
    statusText = moment(props.conversation.lastMessageAt).fromNow();
  }

  return (
    <>
      <MenuItem
        onClick={handleClick}
        disableGutters
        selected={selected}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenuPos({ mouseX: e.clientX, mouseY: e.clientY });
        }}
        sx={{
          px: 1.75,
          py: 1.25,
          overflow: "hidden",
          borderBottom: "1px solid",
          borderColor: "divider",
          transition: "background-color 0.15s ease",
          "&:hover": { bgcolor: "action.hover" },
          "&.Mui-selected": { bgcolor: "action.selected" },
          "&.Mui-selected:hover": { bgcolor: "action.selected" },
        }}
      >
        <ListItemAvatar sx={{ minWidth: 0, mr: 1.5 }}>
          <Badge
            badgeContent={unread}
            color="primary"
            overlap="circular"
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          >
            <Box sx={{ position: "relative", display: "inline-flex" }}>
              <UserAvatar height={48} width={48} username={username} />
              {online && (
                <Box
                  aria-hidden
                  sx={{
                    position: "absolute",
                    bottom: 1,
                    right: 1,
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    bgcolor: "#2e7d32",
                    border: "2px solid",
                    borderColor: "background.default",
                  }}
                />
              )}
            </Box>
          </Badge>
        </ListItemAvatar>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              minWidth: 0,
            }}
          >
            <Typography
              noWrap
              sx={{
                fontWeight: unread > 0 ? 800 : 700,
                fontSize: 15,
                minWidth: 0,
              }}
            >
              {username}
            </Typography>
            <CertifiedBadge
              uid={recipient.userId || recipient._id}
              username={username}
            />
            {privateProfile && (
              <Box
                component="span"
                sx={{
                  display: "inline-flex",
                  color: "text.secondary",
                  flexShrink: 0,
                }}
                title={t("messengerList.privateProfile")}
                aria-label={t("messengerList.privateProfile")}
              >
                <Lock size={13} />
              </Box>
            )}
            <Typography
              component="span"
              variant="caption"
              color="text.secondary"
              sx={{ ml: "auto", pl: 1, flexShrink: 0, whiteSpace: "nowrap" }}
            >
              {timeLabel(props.conversation.lastMessageAt)}
            </Typography>
          </Box>
          <Typography
            variant="body2"
            noWrap
            sx={{
              mt: 0.25,
              fontSize: 13.5,
              color:
                props.typing || unread > 0 ? "primary.main" : "text.secondary",
              fontWeight: unread > 0 ? 600 : 400,
              fontStyle: props.typing ? "italic" : "normal",
            }}
          >
            {statusText}
          </Typography>
        </Box>

        <Menu
          open={menuPos !== null}
          onClose={() => setMenuPos(null)}
          anchorReference="anchorPosition"
          anchorPosition={
            menuPos !== null
              ? { top: menuPos.mouseY, left: menuPos.mouseX }
              : undefined
          }
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem
            onClick={() => {
              setMenuPos(null);
              handleClick();
            }}
          >
            <ListItemIcon>
              <ChatCircle size={18} />
            </ListItemIcon>
            {t("messengerList.openConversation")}
          </MenuItem>
          <MenuItem
            onClick={(e) => {
              setMenuPos(null);
              handleClose(e);
            }}
            sx={{ color: "error.main" }}
          >
            <ListItemIcon sx={{ color: "error.main" }}>
              <Trash size={18} />
            </ListItemIcon>
            {t("messengerList.deleteConversation")}
          </MenuItem>
        </Menu>
      </MenuItem>
    </>
  );
};

export default UserMessengerEntry;
