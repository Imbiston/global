import {
  Box,
  Divider,
  InputAdornment,
  List,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useState } from "react";
import {
  MagnifyingGlass,
  SmileySad as SentimentDissatisfied,
} from "@phosphor-icons/react";
import { ConversationFeedSkeleton } from "./SkeletonLoader";
import NewConversationDialog from "./NewConversationDialog";
import UserMessengerEntry from "./UserMessengerEntry";
import { useI18n } from "../helpers/i18n";

const UserMessengerEntries = (props) => {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();

  const conversations = (props.conversations || []).filter((conversation) => {
    if (!query) return true;
    const name = (
      (conversation.recipient && conversation.recipient.username) ||
      ""
    ).toLowerCase();
    const last =
      typeof conversation.lastMessage === "string"
        ? conversation.lastMessage.toLowerCase()
        : "";
    return name.includes(query) || last.includes(query);
  });

  return (
    <Stack sx={{ height: "100%", minHeight: 0 }}>
      {/* Header: title, compose action and conversation search */}
      <Stack spacing={1.25} sx={{ px: 2, pt: 1.5, pb: 1.25, flexShrink: 0 }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
        >
          <Typography
            variant="h6"
            sx={{
              fontWeight: 800,
              fontFamily: '"Lexend", sans-serif',
              fontSize: 20,
            }}
          >
            {t("nav.messages")}
          </Typography>
          <NewConversationDialog iconOnly onSelect={props.setConservant} />
        </Stack>
        <TextField
          size="small"
          fullWidth
          placeholder={t("messengerList.search")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          inputProps={{ "aria-label": t("messengerList.search") }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <MagnifyingGlass size={18} />
              </InputAdornment>
            ),
            sx: { borderRadius: 999 },
          }}
        />
      </Stack>
      <Divider />

      {props.loading ? (
        <Stack sx={{ height: "100%" }} justifyContent="center">
          <ConversationFeedSkeleton />
        </Stack>
      ) : conversations.length > 0 ? (
        <Box sx={{ flex: 1, minHeight: 0 }}>
          <List sx={{ padding: 0, height: "100%", overflowY: "auto" }}>
            {conversations.map((conversation) => (
              <UserMessengerEntry
                conservant={props.conservant}
                conversation={conversation}
                key={conversation.recipient.username}
                setConservant={props.setConservant}
                onClose={props.onCloseConversation}
                typing={props.typingMap && props.typingMap[conversation._id]}
              />
            ))}
          </List>
        </Box>
      ) : (
        <Stack
          sx={{ flex: 1, px: 2 }}
          justifyContent="center"
          alignItems="center"
          spacing={2}
          textAlign="center"
        >
          <SentimentDissatisfied size={60} />
          <Typography variant="h5">
            {query ? t("messengerList.noResult") : t("messengerList.empty")}
          </Typography>
          {!query && (
            <Typography color="text.secondary" sx={{ maxWidth: "70%" }}>
              {t("messengerList.emptyHint")}
            </Typography>
          )}
        </Stack>
      )}
    </Stack>
  );
};

export default UserMessengerEntries;
