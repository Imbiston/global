import {
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users as GroupRounded,
  UserPlus as PersonAddAlt1Rounded,
  ArrowsClockwise as RefreshRounded,
} from "@phosphor-icons/react";
import { getFollowingUsers, getRecommendedUsers } from "../api/users";
import { UserFeedSkeleton } from "./SkeletonLoader";
import UserEntry from "./UserEntry";
import HorizontalStack from "./util/HorizontalStack";
import { useI18n } from "../helpers/i18n";

const SectionHeader = ({ icon, title, count, onRefresh, refreshing }) => {
  const { t } = useI18n();
  return (
  <HorizontalStack justifyContent="space-between" alignItems="center">
    <HorizontalStack spacing={1} alignItems="center">
      {icon}
      <Typography
        variant="h6"
        sx={{
          fontFamily: '"Lexend", sans-serif',
          fontWeight: 800,
          fontSize: 18,
        }}
      >
        {title}
      </Typography>
      {typeof count === "number" && (
        <Chip label={count} size="small" sx={{ fontWeight: 700 }} />
      )}
    </HorizontalStack>
    {onRefresh && (
      <IconButton
        size="small"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label={t("followingList.refresh", { section: title.toLowerCase() })}
      >
        <RefreshRounded size={18} />
      </IconButton>
    )}
  </HorizontalStack>
  );
};

const FollowingList = () => {
  const { t } = useI18n();
  const [users, setUsers] = useState(undefined);
  const [suggestions, setSuggestions] = useState(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getFollowingUsers().then((data) => {
      if (!cancelled) setUsers(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchSuggestions = async () => {
    setLoadingSuggestions(true);
    const data = await getRecommendedUsers({ size: 5 });
    setSuggestions(data);
    setLoadingSuggestions(false);
  };

  useEffect(() => {
    fetchSuggestions();
  }, []);

  const renderUsers = (list, extraProps = {}) => (
    <Stack>
      {list.map((u) => (
        <UserEntry key={u.userId || u.username} user={u} {...extraProps} />
      ))}
    </Stack>
  );

  return (
    <Stack spacing={0}>
      <Card sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          <SectionHeader
            icon={<GroupRounded size={24} color="#1976d2" />}
            title={t("nav.following")}
            count={Array.isArray(users) ? users.length : undefined}
          />
          <Divider />
          {users === undefined ? (
            <UserFeedSkeleton count={4} />
          ) : users.length === 0 ? (
            <Stack
              spacing={1}
              alignItems="center"
              sx={{ py: 4, color: "text.secondary", textAlign: "center" }}
            >
              <GroupRounded size={40} style={{ opacity: 0.5 }} />
              <Typography variant="body2">
                {t("followingList.empty")}
              </Typography>
              <Button component={Link} to="/search" size="small" variant="outlined" sx={{ textTransform: "none" }}>
                {t("followingList.findPeople")}
              </Button>
            </Stack>
          ) : (
            renderUsers(users, { allowUnfollow: true })
          )}
        </Stack>
      </Card>

      <Card sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          <SectionHeader
            icon={<PersonAddAlt1Rounded size={24} color="#1976d2" />}
            title={t("sidebar.suggested")}
            onRefresh={fetchSuggestions}
            refreshing={loadingSuggestions}
          />
          <Divider />
          {loadingSuggestions ? (
            <UserFeedSkeleton count={3} />
          ) : suggestions && suggestions.length > 0 ? (
            renderUsers(suggestions)
          ) : (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ py: 3, textAlign: "center" }}
            >
              {t("search.noSuggestions")}
            </Typography>
          )}
        </Stack>
      </Card>
    </Stack>
  );
};

export default FollowingList;
