import { useTheme } from "@emotion/react";
import {
  Avatar,
  Button,
  Card,
  Divider,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useState } from "react";
import Cancel from "@mui/icons-material/Cancel";
import Edit from "@mui/icons-material/Edit";
import { isLoggedIn } from "../helpers/authHelper";
import ContentUpdateEditor from "./ContentUpdateEditor";
import FollowButton from "./FollowButton";
import ProfileFieldsEditor from "./ProfileFieldsEditor";
import UserAvatar from "./UserAvatar";
import UserBadge from "./UserBadge";
import HorizontalStack from "./util/HorizontalStack";

const MobileProfile = (props) => {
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
    <Card sx={{ display: { sm: "block", md: "none" }, mb: 2 }}>
      {user ? (
        <Stack spacing={2}>
          <HorizontalStack spacing={2} justifyContent="space-between">
            <HorizontalStack>
              <UserAvatar width={50} height={50} username={user.username} />
              <Typography variant="h6" textOverflow="ellipses">
                {user.username}
              </Typography>
              <UserBadge badge={user.badge} size={20} />
            </HorizontalStack>

            <Box sx={{ display: { xs: "none", sm: "block" } }}>
              <HorizontalStack spacing={3}>
                <Stack alignItems="center">
                  <Typography>Likes</Typography>
                  <Typography color="text.secondary">
                    <b>{props.profile.posts.likeCount}</b>
                  </Typography>
                </Stack>
                <Stack alignItems="center">
                  <Typography color="text.secondary">Posts</Typography>
                  <Typography color="text.secondary">
                    <b>{props.profile.posts.count}</b>
                  </Typography>
                </Stack>
              </HorizontalStack>
            </Box>
          </HorizontalStack>
          <Divider />
          <Box>
            {currentUser && user._id === currentUser.userId && (
              <IconButton
                onClick={props.handleEditing}
                sx={{ mr: 1 }}
                aria-label={props.editing ? "Cancel edit" : "Edit profile"}
              >
                {props.editing ? (
                  <Cancel sx={{ color: iconColor }} />
                ) : (
                  <Edit sx={{ color: iconColor }} />
                )}
              </IconButton>
            )}
            {user.biography ? (
              <>
                <Typography textAlign="center" variant="p">
                  {user.biography}
                </Typography>
              </>
            ) : (
              <Typography variant="p">
                <i>
                  No bio yet{" "}
                  {currentUser && user._id === currentUser.userId && (
                    <span>- Tap on the edit icon to add your bio</span>
                  )}
                </i>
              </Typography>
            )}
            {!props.editing && user.interests && (
              <Typography variant="p" color="text.secondary">
                <b>Interests: </b>
                {user.interests}
              </Typography>
            )}
            {currentUser && user._id !== currentUser.userId && (
              <HorizontalStack spacing={1} sx={{ mt: 2 }}>
                <FollowButton targetUid={user._id} size="medium" allowUnfollow />
                <Button variant="outlined" onClick={props.handleMessage}>
                  Message
                </Button>
              </HorizontalStack>
            )}
            {props.editing && (
              <Box>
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
                  fullWidth
                  sx={{ mt: 1 }}
                  onClick={props.handleDeleteAccount}
                >
                  Delete account
                </Button>
              </Box>
            )}
          </Box>
        </Stack>
      ) : (
        <>Loading...</>
      )}
    </Card>
  );
};

export default MobileProfile;
