import {
  Badge,
  Divider,
  IconButton,
  ListItemAvatar,
  ListItemText,
  MenuItem,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React from "react";
import Close from "@mui/icons-material/Close";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import HorizontalStack from "./util/HorizontalStack";

import moment from "moment";

const UserMessengerEntry = (props) => {
  const recipient = props.conversation.recipient;
  const username = recipient.username;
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

  let statusText;
  if (props.typing) {
    statusText = `${props.typing} is typing…`;
  } else if (unread > 0) {
    statusText =
      unread === 1 ? "1 new message" : `${unread} new messages`;
  } else if (lastMessage) {
    statusText =
      lastMessage.length > 40 ? lastMessage.slice(0, 40) + "…" : lastMessage;
  } else if (recipient.status === "online") {
    statusText = "Online";
  } else if (recipient.lastSeen) {
    statusText = `Last seen ${moment(recipient.lastSeen).fromNow()}`;
  } else {
    statusText = moment(props.conversation.lastMessageAt).fromNow();
  }

  return (
    <>
      <MenuItem
        onClick={handleClick}
        sx={{ padding: 2 }}
        divider
        disableGutters
        selected={selected}
      >
        <HorizontalStack
          justifyContent="space-between"
          alignItems="center"
          sx={{ width: "100%" }}
        >
          <HorizontalStack spacing={2} alignItems="center">
            <ListItemAvatar sx={{ minWidth: 45 }}>
              <Badge badgeContent={unread} color="error">
                <UserAvatar height={45} width={45} username={username} />
              </Badge>
            </ListItemAvatar>
            <ListItemText
              primary={
                <>
                  {username}
                  <CertifiedBadge
                    uid={recipient.userId || recipient._id}
                    username={username}
                    size={15}
                  />
                </>
              }
              secondary={
                <Typography
                  variant="body2"
                  component="span"
                  sx={
                    props.typing || unread > 0
                      ? { color: "primary.main", fontStyle: "italic" }
                      : undefined
                  }
                >
                  {statusText}
                </Typography>
              }
            />
          </HorizontalStack>
          <IconButton size="small" onClick={handleClose} aria-label="Close conversation options">
            <Close />
          </IconButton>
        </HorizontalStack>
      </MenuItem>
    </>
  );
};

export default UserMessengerEntry;
