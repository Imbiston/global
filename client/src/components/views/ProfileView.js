import { Card, Container, Stack, Tab, Tabs } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { deleteAccount, getUser, updateUser } from "../../api/users";
import { isLoggedIn } from "../../helpers/authHelper";
import { setPageTitle } from "../../helpers/pageTitle";
import {
  invalidateAvatarCache,
  setAvatarCache,
} from "../UserAvatar";
import CommentBrowser from "../CommentBrowser";

import ErrorAlert from "../ErrorAlert";
import FindUsers from "../FindUsers";
import Footer from "../Footer";
import GoBack from "../GoBack";
import GridLayout from "../GridLayout";
import { PostFeedSkeleton } from "../SkeletonLoader";
import MobileProfile from "../MobileProfile";
import Navbar from "../Navbar";
import PostBrowser from "../PostBrowser";
import Profile from "../Profile";
import ProfileTabs from "../ProfileTabs";

const ProfileView = () => {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("posts");
  const user = isLoggedIn();
  const [error, setError] = useState("");
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Browser tab shows "@pseudo" for the viewed profile
  useEffect(() => {
    setPageTitle(params.id ? `@${params.id}` : "Profile");
  }, [params.id]);

  const fetchUser = async () => {
    setLoading(true);
    const data = await getUser(params);
    setLoading(false);
    if (data.error) {
      setError(data.error);
    } else {
      setProfile(data);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const content = e.target.content.value;

    await updateUser(user, { biography: content });

    setProfile({ ...profile, user: { ...profile.user, biography: content } });
    setEditing(false);
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();

    const username = e.target.username.value.trim();
    const avatarUrl = e.target.avatarUrl.value.trim();
    const interests = e.target.interests.value.trim();

    const previousAvatar = profile.user.avatarUrl || "";
    const currentUsername = profile.user.username;

    // Optimistic: show the new avatar instantly everywhere
    setAvatarCache(currentUsername, avatarUrl);
    setProfile({
      ...profile,
      user: { ...profile.user, avatarUrl },
    });

    const data = await updateUser(user, { username, avatarUrl, interests });

    if (data.error) {
      // Rollback: restore the previous avatar
      setAvatarCache(currentUsername, previousAvatar);
      setProfile({
        ...profile,
        user: { ...profile.user, avatarUrl: previousAvatar },
      });
      setError(data.error);
      return;
    }

    const newUsername = data.username || currentUsername;
    setAvatarCache(newUsername, avatarUrl);
    if (newUsername !== currentUsername) {
      invalidateAvatarCache(currentUsername);
    }

    if (data.username && data.username !== profile.user.username) {
      navigate("/users/" + data.username);
      return;
    }

    setProfile({
      ...profile,
      user: {
        ...profile.user,
        username: newUsername,
        avatarUrl,
        interests,
      },
    });
    setEditing(false);
  };

  const handleEditing = () => {
    setEditing(!editing);
  };

  const handleMessage = () => {
    navigate("/messenger", { state: { user: profile.user } });
  };

  const handleDeleteAccount = async () => {
    if (
      !window.confirm(
        "Delete your account? This permanently removes your profile, posts, comments and likes. This cannot be undone."
      )
    ) {
      return;
    }

    const data = await deleteAccount(user);

    if (data.error) {
      setError(data.error);
      return;
    }

    navigate("/");
  };

  useEffect(() => {
    fetchUser();
  }, [location]);

  const validate = (content) => {
    let error = "";

    if (content.length > 250) {
      error = "Bio cannot be longer than 250 characters";
    }

    return error;
  };

  let tabs;
  if (profile) {
    tabs = {
      posts: (
        <PostBrowser
          profileUser={profile.user}
          contentType="posts"
          key="posts"
        />
      ),
      liked: (
        <PostBrowser
          profileUser={profile.user}
          contentType="liked"
          key="liked"
        />
      ),
      comments: <CommentBrowser profileUser={profile.user} />,
    };
  }

  return (
    <Container component="main">
      <Navbar />

      <GridLayout
        left={
          <>
            <MobileProfile
              profile={profile}
              editing={editing}
              handleSubmit={handleSubmit}
              handleProfileSubmit={handleProfileSubmit}
              handleEditing={handleEditing}
              handleMessage={handleMessage}
              handleDeleteAccount={handleDeleteAccount}
              validate={validate}
            />
            <Stack spacing={2}>
              {profile ? (
                <>
                  <ProfileTabs tab={tab} setTab={setTab} />

                  {tabs[tab]}
                </>
              ) : (
                <PostFeedSkeleton />
              )}
              {error && <ErrorAlert error={error} />}
            </Stack>
          </>
        }
        right={
          <Stack spacing={2}>
            <Profile
              profile={profile}
              editing={editing}
              handleSubmit={handleSubmit}
              handleProfileSubmit={handleProfileSubmit}
              handleEditing={handleEditing}
              handleMessage={handleMessage}
              handleDeleteAccount={handleDeleteAccount}
              validate={validate}
            />

            <FindUsers />
            <Footer />
          </Stack>
        }
      />
    </Container>
  );
};

export default ProfileView;
