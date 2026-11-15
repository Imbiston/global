import React from "react";
import { useNavigate } from "react-router-dom";
import HorizontalStack from "./util/HorizontalStack";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import FollowButton from "./FollowButton";
import { Typography } from "@mui/material";

const UserEntry = ({ user }) => {
  const navigate = useNavigate();

  return (
    <HorizontalStack
      justifyContent="space-between"
      key={user.username}
      onClick={() => navigate("/users/" + user.username)}
      sx={{ cursor: "pointer", borderRadius: 1, "&:hover": { bgcolor: "action.hover" } }}
    >
      <HorizontalStack>
        <UserAvatar width={30} height={30} username={user.username} />
        <Typography>
          {user.username}
          <CertifiedBadge
            uid={user.userId || user._id}
            username={user.username}
            size={16}
          />
        </Typography>
      </HorizontalStack>
      <FollowButton targetUid={user.userId} size="medium" />
    </HorizontalStack>
  );
};

export default UserEntry;
