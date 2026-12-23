import {
  Alert,
  Box,
  Card,
  Container,
  Stack,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Lock } from "@phosphor-icons/react";
import { getUser, updateUser } from "../../api/users";
import { getRelationship } from "../../api/follows";
import { isLoggedIn, isStaff } from "../../helpers/authHelper";
import { useI18n } from "../../helpers/i18n";
import {
  normalizePrivacy,
  canViewProfile,
  canViewMedia,
  canMessage,
} from "../../helpers/privacy";
import { isBlocked } from "../../helpers/blocks";
import { setPageTitle } from "../../helpers/pageTitle";
import {
  invalidateAvatarCache,
  setAvatarCache,
} from "../UserAvatar";
import CommentBrowser from "../CommentBrowser";

import ErrorAlert from "../ErrorAlert";
import GridLayout from "../GridLayout";
import Sidebar from "../Sidebar";
import { PostFeedSkeleton } from "../SkeletonLoader";
import Navbar from "../Navbar";
import PostBrowser from "../PostBrowser";
import SimilarProfiles from "../SimilarProfiles";
import Profile from "../Profile";
import ProfileEditDialog from "../ProfileEditDialog";
import ProfileTabs from "../ProfileTabs";
import ModerationAppealForm from "../ModerationAppealForm";
import NotFound from "./NotFound";

const ProfileView = () => {
  // Render one profile card only: a hidden one would still count in the
  // Stack spacing and push the visible card down.

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [relationship, setRelationship] = useState(null);
  const [editing, setEditing] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [saving, setSaving] = useState(false);
  const [staff, setStaff] = useState(false);
  const user = isLoggedIn();
  const [error, setError] = useState("");
  const params = useParams();
  const routeUsername = (params.username || params.id || "").replace(
    /^@/,
    ""
  );
  const tab = ["posts", "liked", "comments", "mentions"].includes(params.tab)
    ? params.tab
    : "posts";
  const navigate = useNavigate();
  const { t } = useI18n();

  const setTab = (nextTab) => {
    if (!routeUsername) return;
    navigate(`/@${routeUsername}/${nextTab}`, { replace: true });
  };

  // Browser tab shows "@pseudo" for the viewed profile
  useEffect(() => {
    setPageTitle(routeUsername ? `@${routeUsername}` : t("nav.profile"));
  }, [routeUsername, t]);

  const fetchUser = async () => {
    setLoading(true);
    const data = await getUser({ id: routeUsername });

    if (!data.error) {
      const targetUid = data.user && (data.user._id || data.user.userId);
      if (user && targetUid && user.userId !== targetUid) {
        try {
          setBlockedByMe(await isBlocked(targetUid));
        } catch (e) {
          setBlockedByMe(false);
        }
      } else {
        setBlockedByMe(false);
      }
      let relationshipValue = {
        isSelf: false,
        viewerFollows: false,
        targetFollows: false,
      };
      if (user && targetUid) {
        relationshipValue = await getRelationship(
          user.userId || user._id,
          targetUid
        );
      }
      setRelationship(relationshipValue);
      setProfile(data);
    } else {
      setError(data.error);
    }
    setLoading(false);
  };

  const refreshRelationship = async () => {
    if (!profile || !profile.user || !user) return;
    const targetUid = profile.user._id || profile.user.userId;
    setRelationship(await getRelationship(user.userId || user._id, targetUid));
  };

  // Called by the dedicated ProfileEditDialog with every editable field.
  const handleProfileSave = async (values) => {
    if (!profile || saving) return;

    setSaving(true);
    setError("");

    const previousAvatar = profile.user.avatarUrl || "";
    const currentUsername = profile.user.username;
    const nextAvatar = values.avatarUrl || "";

    // Optimistic: show the new avatar instantly everywhere.
    setAvatarCache(currentUsername, nextAvatar);

    const payload = {
      username: values.username,
      avatarUrl: nextAvatar,
      bannerUrl: values.bannerUrl || "",
      bannerColor: values.bannerColor || "",
      biography: values.biography || "",
      city: values.city || "",
      country: values.country || "",
      website: values.website || "",
    };

    const data = await updateUser(user, payload);
    setSaving(false);

    if (data.error) {
      // Rollback the optimistic avatar.
      setAvatarCache(currentUsername, previousAvatar);
      setError(data.error);
      return;
    }

    const newUsername = data.username || currentUsername;
    setAvatarCache(newUsername, nextAvatar);
    if (newUsername !== currentUsername) {
      invalidateAvatarCache(currentUsername);
    }

    setProfile({
      ...profile,
      user: {
        ...profile.user,
        username: newUsername,
        avatarUrl: nextAvatar,
        bannerUrl: values.bannerUrl || "",
        bannerColor: values.bannerColor || "",
        biography: values.biography || "",
        city: values.city || "",
        country: values.country || "",
        website: values.website || "",
      },
    });
    setEditing(false);

    if (data.username && data.username !== routeUsername) {
      navigate("/@" + data.username);
    }
  };

  const handleEditing = () => {
    setEditing(!editing);
  };

  const privacy = normalizePrivacy(profile && profile.user && profile.user.privacy);
  const restricted =
    !!profile && !staff && !canViewProfile(privacy, relationship);
  const hideMedia = !!profile && !staff && !canViewMedia(privacy, relationship);
  const canSendMessage =
    !!profile && !blockedByMe && (staff || canMessage(privacy, relationship));
  const suspended = !!(profile && profile.user && profile.user.suspended);
  const banned = !!(profile && profile.user && profile.user.banned);
  // A suspended account keeps its pseudo/@ but everything else is hidden,
  // except for the staff who need to see it to moderate.
  const suspendedOnly = (suspended || banned) && !staff;
  const contentHidden = restricted || blockedByMe || suspendedOnly;
  const isSelf = !!(
    user &&
    profile &&
    profile.user &&
    (user.userId || user._id) === (profile.user._id || profile.user.userId)
  );

  const handleMessage = () => {
    if (blockedByMe) {
      setError(t("profileView.blockedMessage"));
      return;
    }
    if (!canSendMessage) {
      setError(t("profileView.noMessages"));
      return;
    }
    navigate(`/messages/${profile.user.username}`);
  };

  useEffect(() => {
    if (!routeUsername) {
      setLoading(false);
      setError(t("profileView.userNotFound"));
      return;
    }
    fetchUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeUsername]);

  useEffect(() => {
    if (!user || !(user.userId || user._id)) return;
    let cancelled = false;
    isStaff(user.userId || user._id).then((value) => {
      if (!cancelled) setStaff(value);
    });
    return () => {
      cancelled = true;
    };
  }, [user && (user.userId || user._id)]);

  if (!routeUsername) {
    return <NotFound />;
  }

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
      media: (
        <PostBrowser
          profileUser={profile.user}
          contentType="posts"
          key="media"
          mediaOnly
          emptyLabel={t("profileView.noMedia")}
        />
      ),
    };
  }

  return (
    <Container component="main">
      <Navbar hideOnLg />

      <GridLayout
        left={
          <Stack spacing={0}>
            <Box sx={{ position: "static", zIndex: 5, bgcolor: "background.default", pb: 1 }}>
              {(suspended || banned) && staff && (
                <Alert severity="warning" sx={{ mb: 1 }}>
                  {banned ? t("profileView.banned") : t("profileView.suspended")}{" "}
                  {t("profileView.staffNote")}
                </Alert>
              )}
              {suspendedOnly && (
                <Card sx={{ p: 3, textAlign: "center" }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    {profile.user.username}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    @{profile.user.username}
                  </Typography>
                  <Alert severity="warning" sx={{ mt: 2, textAlign: "left" }}>
                    {banned
                      ? t("profileView.bannedHidden")
                      : t("profileView.suspendedHidden")}
                  </Alert>
                  {isSelf && (suspended || banned) && (
                    <ModerationAppealForm uid={user.userId || user._id} />
                  )}
                </Card>
              )}
              {!suspendedOnly && (
                <Box>
                  <Profile
                    profile={profile}
                    editing={editing}
                    handleEditing={handleEditing}
                    handleMessage={handleMessage}
                    restricted={restricted}
                    hideMedia={hideMedia}
                    canMessage={canSendMessage}
                    blockedByMe={blockedByMe}
                    onBlockedChange={setBlockedByMe}
                    onFollowChange={refreshRelationship}
                  />
                </Box>
              )}
            </Box>
            {profile && !contentHidden && (
              <SimilarProfiles uid={profile.user._id || profile.user.userId} />
            )}
            {profile ? (
              contentHidden ? (
                <Card sx={{ mt: 2, p: 3, textAlign: "center" }}>
                  <Lock size={36} />
                  <Typography variant="h6" sx={{ fontWeight: 800, mt: 1 }}>
                    {suspendedOnly
                      ? banned
                        ? t("profileView.banned")
                        : t("profileView.suspended")
                      : blockedByMe
                      ? t("profileView.blockedUser")
                      : t("profileView.privateAccount")}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {suspendedOnly
                      ? t("profileView.suspendedUnavailable")
                      : blockedByMe
                      ? t("profileView.blockedContent")
                      : t("profileView.followToSee", {
                          username: profile.user.username,
                        })}
                  </Typography>
                </Card>
              ) : (
                <>
                  <ProfileTabs tab={tab} setTab={setTab} />

                  {tabs[tab]}
                </>
              )
            ) : (
              <PostFeedSkeleton />
            )}
            {error && <ErrorAlert error={error} />}
          </Stack>
        }
        right={<Sidebar />}
      />

      {profile && (
        <ProfileEditDialog
          open={editing}
          user={profile.user}
          onClose={() => setEditing(false)}
          onSave={handleProfileSave}
          saving={saving}
          error={error}
        />
      )}
    </Container>
  );
};

export default ProfileView;
