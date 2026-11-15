import { useTheme } from "@emotion/react";
import {
  Avatar,
  Button,
  Card,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useState } from "react";
import Edit from "@mui/icons-material/Edit";
import { isLoggedIn } from "../helpers/authHelper";
import ContentUpdateEditor from "./ContentUpdateEditor";
import FollowButton from "./FollowButton";
import Footer from "./Footer";
import { ProfileSkeleton } from "./SkeletonLoader";
import ProfileFieldsEditor from "./ProfileFieldsEditor";
import UserAvatar from "./UserAvatar";
import UserBadge from "./UserBadge";
import HorizontalStack from "./util/HorizontalStack";

const Profile = (props) => {
  const [user, setUser] = useState(null);
  const currentUser = isLoggedIn();
  const theme = useTheme();
  const iconColor = theme.palette.primary.main;

  useEffect(() => {
    if (props.profile) {
      setUser(props.profile.user);
    }
  }, [props.profile]);

  return (
    <Card>
      {user ? (
        <Stack alignItems="center" spacing={2}>
          <Box my={1}>
            <UserAvatar width={150} height={150} username={user.username} />
          </Box>

          <HorizontalStack spacing={1} alignItems="center">
            <Typography variant="h5">{user.username}</Typography>
            <UserBadge badge={user.badge} size={24} />
          </HorizontalStack>

          {props.editing ? (
            <Stack spacing={1} sx={{ width: "100%" }}>
              {currentUser && user._id === currentUser.userId && (
                <ProfileFieldsEditor
                  user={user}
                  handleSubmit={props.handleProfileSubmit}
                />
              )}
              <ContentUpdateEditor
                handleSubmit={props.handleSubmit}
                originalContent={user.biography}
                validate={props.validate}
              />
              <Button
                color="error"
                variant="outlined"
                onClick={props.handleDeleteAccount}
              >
                Delete account
              </Button>
            </Stack>
          ) : user.biography ? (
            <Typography textAlign="center" variant="p">
              {user.biography}
            </Typography>
          ) : (
            <Typography variant="p">
              <i>No bio yet</i>
            </Typography>
          )}

          {!props.editing && user.interests && (
            <Typography textAlign="center" variant="p" color="text.secondary">
              <b>Interests: </b>
              {user.interests}
            </Typography>
          )}

          {currentUser && user._id === currentUser.userId && (
            <Box>
              <Button
                startIcon={<Edit sx={{ color: iconColor }} />}
                onClick={props.handleEditing}
              >
                {props.editing ? <>Cancel</> : <>Edit profile</>}
              </Button>
            </Box>
          )}

          {currentUser && user._id !== currentUser.userId && (
            <HorizontalStack spacing={1}>
              <FollowButton targetUid={user._id} size="medium" allowUnfollow />
              <Button variant="outlined" onClick={props.handleMessage}>
                Message
              </Button>
            </HorizontalStack>
          )}

          <HorizontalStack>
            {props.profile.followCounts && (
              <>
                <Typography color="text.secondary">
                  Followers <b>{props.profile.followCounts.followers}</b>
                </Typography>
                <Typography color="text.secondary">
                  Following <b>{props.profile.followCounts.following}</b>
                </Typography>
              </>
            )}
            <Typography color="text.secondary">
              Likes <b>{props.profile.posts.likeCount}</b>
            </Typography>
            <Typography color="text.secondary">
              Posts <b>{props.profile.posts.count}</b>
            </Typography>
          </HorizontalStack>
        </Stack>
      ) : (
        <ProfileSkeleton />
      )}
    </Card>
  );
};

export default Profile;
