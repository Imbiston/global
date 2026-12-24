import { Card, IconButton, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { User as PersonOutline, ArrowsClockwise as Refresh } from "@phosphor-icons/react";
import { getRecommendedUsers } from "../api/users";
import { useI18n } from "../helpers/i18n";
import { UserFeedSkeleton } from "./SkeletonLoader";
import UserEntry from "./UserEntry";
import HorizontalStack from "./util/HorizontalStack";

const FindUsers = () => {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState(null);

  const fetchUsers = async () => {
    setLoading(true);
    const startedAt = Date.now();
    const data = await getRecommendedUsers({ size: 3 });
    // Keep the skeleton visible for a moment, even when the load is instant.
    const elapsed = Date.now() - startedAt;
    if (elapsed < 500) {
      await new Promise((resolve) => setTimeout(resolve, 500 - elapsed));
    }
    setLoading(false);
    setUsers(data);
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleClick = () => {
    fetchUsers();
  };

  return (
    <Card>
      <Stack spacing={2}>
        <HorizontalStack justifyContent="space-between">
          <HorizontalStack>
            <PersonOutline size={18} />
            <Typography>{t("sidebar.suggested")}</Typography>
          </HorizontalStack>
          <IconButton
            sx={{ padding: 0, "&:hover": { bgcolor: "transparent", color: "#fff" } }}
            disabled={loading}
            onClick={handleClick}
            aria-label={t("sidebar.refreshSuggestions")}
          >
            <Refresh size={24} />
          </IconButton>
        </HorizontalStack>


        {loading ? (
          <UserFeedSkeleton count={3} />
        ) : (
          <Stack>
            {users &&
              users.map((user) => (
                <UserEntry user={user} key={user.username} />
              ))}
          </Stack>
        )}
      </Stack>
    </Card>
  );
};

export default FindUsers;
