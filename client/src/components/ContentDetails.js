import { Avatar, Typography } from "@mui/material";
import React from "react";
import HorizontalStack from "./util/HorizontalStack";
import Moment from "react-moment";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import FollowButton from "./FollowButton";
import { Link } from "react-router-dom";

const ContentDetails = ({ username, userId, createdAt, edited, preview }) => {
  return (
    <HorizontalStack sx={{}}>
      <UserAvatar width={30} height={30} username={username} />
      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
        <Link
          color="inherit"
          underline="hover"
          onClick={(e) => {
            e.stopPropagation();
          }}
          to={"/users/" + username}
        >
          {username}
        </Link>
        <CertifiedBadge uid={userId} username={username} size={14} />
        {!preview && (
          <>
            {" "}
            · <Moment fromNow>{createdAt}</Moment> {edited && <>(Edited)</>}
          </>
        )}
      </Typography>
      {userId && <FollowButton targetUid={userId} />}
    </HorizontalStack>
  );
};

export default ContentDetails;
