import {
  Avatar,
  Card,
  Divider,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import PersonOutline from "@mui/icons-material/PersonOutline";
import Refresh from "@mui/icons-material/Refresh";
import { Link } from "react-router-dom";
import { getRecommendedUsers } from "../api/users";
import { UserFeedSkeleton } from "./SkeletonLoader";
import UserAvatar from "./UserAvatar";
import HorizontalStack from "./util/HorizontalStack";
import UserEntry from "./UserEntry";

const FindUsers = () => {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState(null);

  const fetchUsers = async () => {
    setLoading(true);
    const data = await getRecommendedUsers({ size: 5 });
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
            <PersonOutline />
            <Typography>Suggested for you</Typography>
          </HorizontalStack>
          <IconButton
            sx={{ padding: 0 }}
            disabled={loading}
            onClick={handleClick}
            aria-label="Refresh suggestions"
          >
            <Refresh />
          </IconButton>
        </HorizontalStack>

        <Divider />

        {loading ? (
          <UserFeedSkeleton />
        ) : (
          users &&
          users.map((user) => <UserEntry user={user} key={user.username} />)
        )}
      </Stack>
    </Card>
  );
};

export default FindUsers;
