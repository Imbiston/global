import { Box, Button, Card, Container, Stack, Typography } from "@mui/material";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import Moment from "react-moment";
import {
  Bell as NotificationsRounded,
  Heart as FavoriteRounded,
  ChatCircle as ChatBubbleRounded,
  UserPlus as PersonAddRounded,
  Repeat as RepeatRounded,
} from "@phosphor-icons/react";
import { db } from "../../firebase";
import { isLoggedIn } from "../../helpers/authHelper";
import { markAllNotificationsRead, markNotificationRead } from "../../api/notifications";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import Sidebar from "../Sidebar";
import UserAvatar from "../UserAvatar";
import StackedAvatars from "../StackedAvatars";
import HorizontalStack from "../util/HorizontalStack";
import { useI18n } from "../../helpers/i18n";

const TYPE_ICONS = {
  like: FavoriteRounded,
  comment: ChatBubbleRounded,
  follow: PersonAddRounded,
  repost: RepeatRounded,
  reply: ChatBubbleRounded,
};

const TYPE_LABELS = {
  like: "notifications.likedPost",
  comment: "notifications.commentedPost",
  follow: "notifications.followedYou",
  repost: "notifications.repostedPost",
  reply: "notifications.repliedComment",
};

const GROUP_LABELS = {
  like: "notifications.group.like",
  comment: "notifications.group.comment",
  follow: "notifications.group.follow",
  repost: "notifications.group.repost",
  reply: "notifications.group.reply",
};

// Groups notifications about the same target (e.g. 3 likes on one post)
// so the list stays short. Groups are ordered by their latest event.
const groupNotifications = (list) => {
  const groups = [];
  const byKey = new Map();
  list.forEach((n) => {
    const key = [n.type || "", n.postId || "", n.commentId || ""].join("|");
    const existing = byKey.get(key);
    if (existing) {
      existing.items.push(n);
      if (n.actorPseudo && !existing.actors.includes(n.actorPseudo)) {
        existing.actors.push(n.actorPseudo);
      }
      existing.unread = existing.unread || n.read !== true;
    } else {
      const group = {
        key,
        type: n.type,
        items: [n],
        actors: n.actorPseudo ? [n.actorPseudo] : [],
        unread: n.read !== true,
      };
      byKey.set(key, group);
      groups.push(group);
    }
  });
  groups.forEach((g) => {
    g.items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    g.latest = g.items[0];
  });
  return groups.sort(
    (a, b) => (b.latest.createdAt || 0) - (a.latest.createdAt || 0)
  );
};

const NotificationsView = () => {
  const { t } = useI18n();
  const user = isLoggedIn();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [markingAll, setMarkingAll] = useState(false);
  // Notifications already handled in this visit (avoids retry loops if a
  // write is refused, while still handling new ones arriving on the page).
  const autoReadTried = useRef(new Set());

  useEffect(() => {
    if (!user || !user.userId) return undefined;
    const unsub = onValue(
      ref(db, `postit/notifications/${user.userId}`),
      (snap) => {
        const list = [];
        snap.forEach((child) => {
          list.push({ id: child.key, ...(child.val() || {}) });
        });
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setItems(list);
      }
    );
    return () => unsub();
  }, [user && user.userId]);

  // Opening the notifications page counts as seeing them: clear the red
  // badge shortly after they are displayed (and for new ones arriving
  // while the page stays open).
  useEffect(() => {
    if (!user || !user.userId) return undefined;
    const pending = items.filter(
      (item) => item.read !== true && !autoReadTried.current.has(item.id)
    );
    if (!pending.length) return undefined;
    pending.forEach((item) => autoReadTried.current.add(item.id));
    const timer = setTimeout(async () => {
      const ok = await markAllNotificationsRead(user.userId);
      if (!ok) {
        // Allow retry on next render if write failed.
        pending.forEach((item) => autoReadTried.current.delete(item.id));
        return;
      }
      // Listener will also update, but reflect immediately.
      setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    }, 1500);
    return () => clearTimeout(timer);
  }, [items, user]);

  const openNotification = (notif) => {
    if (notif.read !== true && user && user.userId) {
      // Mark this one read immediately, then persist in the background.
      setItems((prev) =>
        prev.map((item) =>
          item.id === notif.id ? { ...item, read: true } : item
        )
      );
      markNotificationRead(user.userId, notif.id);
    }
    if (notif.url) {
      navigate(notif.url);
    } else if (notif.type === "message" && notif.actorPseudo) {
      navigate("/messages/" + notif.actorPseudo);
    } else if (notif.postId) {
      navigate(
        "/p/" +
          notif.postId +
          (notif.commentId ? "#comment-" + notif.commentId : "")
      );
    } else if (notif.actorPseudo) {
      navigate("/@" + notif.actorPseudo);
    }
  };

  const openGroup = (group) => {
    if (group.unread && user && user.userId) {
      const ids = new Set(group.items.map((item) => item.id));
      setItems((prev) =>
        prev.map((item) => (ids.has(item.id) ? { ...item, read: true } : item))
      );
      group.items.forEach((item) => {
        if (item.read !== true) markNotificationRead(user.userId, item.id);
      });
    }
    openNotification({ ...group.latest, read: true });
  };

  const handleMarkAllRead = async () => {
    if (!user || !user.userId || markingAll) return;
    setMarkingAll(true);
    // Optimistic: clear the badge and the unread tint right away.
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    await markAllNotificationsRead(user.userId);
    setMarkingAll(false);
  };

  const hasUnread = items.some((item) => item.read !== true);
  const groups = groupNotifications(items);

  return (
    <Container component="main">
      <Navbar hideOnLg />
      <GridLayout
        left={
          <Stack spacing={1.5}>
            <Card sx={{ p: 2 }}>
              <HorizontalStack
                justifyContent="space-between"
                alignItems="center"
              >
                <HorizontalStack spacing={1} alignItems="center">
                  <NotificationsRounded size={24} color="#1976d2" />
                  <Typography
                    variant="h6"
                    sx={{
                      fontFamily: '"Lexend", sans-serif',
                      fontWeight: 800,
                      fontSize: 18,
                    }}
                  >
                    {t("nav.notifications")}
                  </Typography>
                </HorizontalStack>
                <Button
                  size="small"
                  disabled={!hasUnread || markingAll}
                  onClick={handleMarkAllRead}
                >
                  {t("notifications.markAllRead")}
                </Button>
              </HorizontalStack>
            </Card>

            {items.length === 0 ? (
              <Card sx={{ p: 4, textAlign: "center" }}>
                <NotificationsRounded
                  size={40}
                  style={{ opacity: 0.4, marginBottom: 8 }}
                />
                <Typography color="text.secondary">
                  {t("notifications.empty")}
                </Typography>
              </Card>
            ) : (
              <Stack spacing={1}>
                {groups.map((group) => {
                  const notif = group.latest;
                  const count = group.items.length;
                  const grouped = count > 1;
                  const Icon = TYPE_ICONS[notif.type] || NotificationsRounded;
                  return (
                    <Card
                      key={group.key}
                      onClick={() =>
                        grouped ? openGroup(group) : openNotification(notif)
                      }
                      sx={{
                        p: 1.5,
                        cursor: "pointer",
                        bgcolor: group.unread
                          ? "rgba(25,118,210,0.06)"
                          : "background.paper",
                        "&:hover": { bgcolor: "action.hover" },
                      }}
                    >
                      <HorizontalStack spacing={1.5} alignItems="center">
                        <Box
                          aria-hidden
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            flexShrink: 0,
                            bgcolor: group.unread ? "error.main" : "transparent",
                          }}
                        />
                        {grouped ? (
                          <StackedAvatars usernames={group.actors} />
                        ) : (
                          <UserAvatar
                            username={notif.actorPseudo}
                            width={36}
                            height={36}
                          />
                        )}
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography variant="body2">
                            {grouped ? (
                              t(GROUP_LABELS[notif.type] || "notifications.likedPost", {
                                count,
                              })
                            ) : notif.text ? (
                              notif.text
                            ) : (
                              <>
                                <b>@{notif.actorPseudo || t("notifications.someone")}</b>{" "}
                                {TYPE_LABELS[notif.type]
                                  ? t(TYPE_LABELS[notif.type])
                                  : ""}
                              </>
                            )}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            <Moment fromNow>{notif.createdAt}</Moment>
                          </Typography>
                        </Box>
                        <Icon size={18} color="#1976d2" />
                      </HorizontalStack>
                    </Card>
                  );
                })}
              </Stack>
            )}
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default NotificationsView;
