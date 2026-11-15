import { Box, Divider, List, Stack, Typography } from "@mui/material";
import React from "react";
import SentimentDissatisfied from "@mui/icons-material/SentimentDissatisfied";
import MsIcon from "./MsIcon";
import { ConversationFeedSkeleton } from "./SkeletonLoader";
import UserMessengerEntry from "./UserMessengerEntry";
import HorizontalStack from "./util/HorizontalStack";

const UserMessengerEntries = (props) => {
  return !props.loading ? (
    <>
      {props.conversations.length > 0 ? (
        <Stack>
          <HorizontalStack
            alignItems="center"
            spacing={2}
            sx={{ px: 2, height: "60px" }}
          >
            <MsIcon name="send" size={30} />
            <Typography>
              <b>Your Conversations</b>
            </Typography>
          </HorizontalStack>
          <Divider />
          <Box sx={{ height: "calc(100vh - 171px)" }}>
            <Box sx={{ height: "100%" }}>
              <List sx={{ padding: 0, maxHeight: "100%", overflowY: "auto" }}>
                {props.conversations.map((conversation) => (
                  <UserMessengerEntry
                    conservant={props.conservant}
                    conversation={conversation}
                    key={conversation.recipient.username}
                    setConservant={props.setConservant}
                    onClose={props.onCloseConversation}
                    typing={
                      props.typingMap && props.typingMap[conversation._id]
                    }
                  />
                ))}
              </List>
            </Box>
          </Box>
        </Stack>
      ) : (
        <Stack
          sx={{ height: "100%" }}
          justifyContent="center"
          alignItems="center"
          spacing={2}
          textAlign="center"
        >
          <SentimentDissatisfied sx={{ fontSize: 60 }} />
          <Typography variant="h5">No Conversations</Typography>
          <Typography color="text.secondary" sx={{ maxWidth: "70%" }}>
            Click 'Message' on another user's profile to start a conversation
          </Typography>
        </Stack>
      )}
    </>
  ) : (
    <Stack sx={{ height: "100%" }} justifyContent="center">
      <ConversationFeedSkeleton />
    </Stack>
  );
};

export default UserMessengerEntries;
