import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  TextField,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { Plus } from "@phosphor-icons/react";
import { getRecommendedUsers, searchUsers } from "../api/users";
import UserAvatar from "./UserAvatar";
import { useI18n } from "../helpers/i18n";

// Empty messenger: pick any profile (search) or a suggestion to start a
// conversation. Reuses the existing conversation flow via onSelect.
const NewConversationDialog = ({ onSelect, iconOnly = false }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const q = query.trim();
        const results = q
          ? await searchUsers(q)
          : await getRecommendedUsers({ size: 30 });
        if (!cancelled) {
          setUsers(
            (results || []).map((u) => ({
              ...u,
              _id: u._id || u.userId,
            }))
          );
        }
      } catch (err) {
        console.log("profile picker failed", err);
        if (!cancelled) setUsers([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  return (
    <>
      {iconOnly ? (
        <IconButton
          color="primary"
          onClick={() => setOpen(true)}
          aria-label={t("newConversation.title")}
          title={t("newConversation.title")}
        >
          <Plus size={22} weight="bold" />
        </IconButton>
      ) : (
        <Button
          variant="contained"
          startIcon={<Plus size={18} weight="bold" />}
          onClick={() => setOpen(true)}
        >
          {t("newConversation.title")}
        </Button>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>{t("newConversation.title")}</DialogTitle>
        <DialogContent dividers>
          <TextField
            autoFocus
            fullWidth
            size="small"
            placeholder={t("newConversation.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            inputProps={{ "aria-label": t("newConversation.searchAria") }}
          />
          <List sx={{ mt: 1 }}>
            {users.map((u) => (
              <ListItemButton
                key={u.userId || u.username}
                onClick={() => {
                  if (onSelect) onSelect(u);
                  setOpen(false);
                }}
              >
                <ListItemAvatar>
                  <UserAvatar username={u.username} width={36} height={36} />
                </ListItemAvatar>
                <ListItemText
                  primary={u.username}
                  secondary={"@" + u.username}
                  primaryTypographyProps={{ fontWeight: 700 }}
                />
              </ListItemButton>
            ))}
            {!loading && users.length === 0 && (
              <ListItemText
                primary={t("newConversation.noProfile")}
                sx={{ p: 2, textAlign: "center" }}
                primaryTypographyProps={{ color: "text.secondary" }}
              />
            )}
          </List>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default NewConversationDialog;
