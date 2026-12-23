import { Card, Container, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { BookmarkSimple as BookmarkRounded } from "@phosphor-icons/react";
import { isLoggedIn } from "../../helpers/authHelper";
import { getSavedPosts } from "../../api/saved";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import Sidebar from "../Sidebar";
import PostCard from "../PostCard";
import { PostFeedSkeleton } from "../SkeletonLoader";
import { useI18n } from "../../helpers/i18n";

const SavedView = () => {
  const { t } = useI18n();
  const user = isLoggedIn();
  const [posts, setPosts] = useState(null);

  useEffect(() => {
    if (!user) return;
    getSavedPosts(user.userId).then(setPosts);
  }, [user && user.userId]);

  // Removing a saved post updates the list immediately, without reload.
  useEffect(() => {
    const onChange = (e) => {
      const detail = e.detail || {};
      if (detail.saved === false && detail.postId) {
        setPosts((prev) =>
          prev ? prev.filter((p) => p._id !== detail.postId) : prev
        );
      }
    };
    window.addEventListener("Global:saved-changed", onChange);
    return () => window.removeEventListener("Global:saved-changed", onChange);
  }, []);

  return (
    <Container component="main">
      <Navbar hideOnLg />
      <GridLayout
        left={
          <Stack spacing={0}>
            <Card sx={{ p: 2 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <BookmarkRounded size={24} color="#1976d2" />
                <Typography
                  variant="h6"
                  sx={{
                    fontFamily: '"Lexend", sans-serif',
                    fontWeight: 800,
                    fontSize: 18,
                  }}
                >
                  {t("saved.savedPosts")}
                </Typography>
              </Stack>
            </Card>
            {posts === null ? (
              <PostFeedSkeleton />
            ) : posts.length === 0 ? (
              <Card sx={{ p: 4, textAlign: "center" }}>
                <Typography color="text.secondary">
                  {t("saved.empty")}
                </Typography>
              </Card>
            ) : (
              posts.map((post) => (
                <PostCard preview="primary" key={post._id} post={post} />
              ))
            )}
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default SavedView;
