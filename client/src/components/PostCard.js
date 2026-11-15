import {
  Button,
  Card,
  IconButton,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useState } from "react";
import Cancel from "@mui/icons-material/Cancel";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Edit from "@mui/icons-material/Edit";
import { useNavigate } from "react-router-dom";
import {
  deletePost,
  likePost,
  repostPost,
  unrepostPost,
  trackPostView,
  unlikePost,
  updatePost,
} from "../api/posts";
import { isLoggedIn } from "../helpers/authHelper";
import ContentDetails from "./ContentDetails";

import LikeBox from "./LikeBox";
import PostContentBox from "./PostContentBox";
import HorizontalStack from "./util/HorizontalStack";

import ContentUpdateEditor from "./ContentUpdateEditor";
import Markdown from "./Markdown";
import MsIcon from "./MsIcon";
import RepostedPost from "./RepostedPost";

import "./postCard.css";

const PostCard = (props) => {
  const { preview, removePost } = props;
  let postData = props.post;
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const user = isLoggedIn();
  const isAuthor = user && user.username === postData.poster.username;

  const theme = useTheme();
  const iconColor = theme.palette.primary.main;

  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [post, setPost] = useState(postData);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [liked, setLiked] = useState(!!post.liked);
  const [likePending, setLikePending] = useState(false);
  const [shared, setShared] = useState(false);
  const [reposted, setReposted] = useState(!!post.reposted);
  const [repostPending, setRepostPending] = useState(false);

  useEffect(() => {
    const stopTracking = trackPostView(post._id, user);
    return stopTracking;
  }, [post._id]);

  let maxHeight = null;
  if (preview === "primary") {
    maxHeight = 250;
  }

  const handleDeletePost = async (e) => {
    e.stopPropagation();

    if (!confirm) {
      setConfirm(true);
    } else {
      setLoading(true);
      await deletePost(post._id, isLoggedIn());
      setLoading(false);
      if (preview) {
        removePost(post);
      } else {
        navigate("/");
      }
    }
  };

  const handleEditPost = async (e) => {
    e.stopPropagation();

    setEditing(!editing);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const content = e.target.content.value;
    await updatePost(post._id, isLoggedIn(), { content });
    setPost({ ...post, content, edited: true });
    setEditing(false);
  };

  const handleShare = async (e) => {
    e.stopPropagation();
    const url = `${window.location.origin}/posts/${post._id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch (err) {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  };

  // Repost is a toggle: click to repost (icon turns primary), click
  // again to remove your repost.
  const handleRepost = async (e) => {
    e.stopPropagation();
    if (!user || repostPending || isAuthor || preview === "secondary") return;

    const wasReposted = reposted;
    const delta = wasReposted ? -1 : 1;

    setRepostPending(true);
    setReposted(!wasReposted);
    setPost({
      ...post,
      repostCount: Math.max(0, (post.repostCount || 0) + delta),
    });

    const data = wasReposted
      ? await unrepostPost(post._id, user)
      : await repostPost(post, user);

    setRepostPending(false);

    if (!data || data.error) {
      setReposted(wasReposted);
      setPost({
        ...post,
        repostCount: Math.max(0, (post.repostCount || 0) - delta),
      });
    }
  };

  const handleLike = async (newLiked) => {
    if (likePending || newLiked === liked || !user) return;

    const previousLiked = liked;
    const previousCount = likeCount;

    setLikePending(true);
    setLiked(newLiked);
    setLikeCount(
      newLiked ? previousCount + 1 : Math.max(0, previousCount - 1)
    );

    const data = newLiked
      ? await likePost(post._id, user)
      : await unlikePost(post._id, user);

    setLikePending(false);

    if (data && data.error) {
      setLiked(previousLiked);
      setLikeCount(previousCount);
      setPost({ ...post, liked: previousLiked });
      console.error(data.error);
    } else {
      setPost({ ...post, liked: newLiked });
    }
  };

  return (
    <Card sx={{ padding: 0 }} className="post-card">
      <Box className={preview}>
        <HorizontalStack spacing={0} alignItems="initial">
          <Stack
            justifyContent="space-between "
            alignItems="center"
            spacing={1}
            sx={{
              backgroundColor: "grey.100",
              width: "50px",
              padding: theme.spacing(1),
            }}
          >
            <LikeBox
              likeCount={likeCount}
              liked={liked}
              pending={likePending}
              onLike={handleLike}
            />
          </Stack>
          <PostContentBox clickable={preview} post={post} editing={editing}>
            <HorizontalStack justifyContent="space-between">
              <ContentDetails
                username={post.poster.username}
                userId={post.poster.userId}
                createdAt={post.createdAt}
                edited={post.edited}
                preview={preview === "secondary"}
              />
              <Box>
                {user &&
                  (isAuthor || user.isAdmin) &&
                  preview !== "secondary" && (
                    <HorizontalStack>
                      <IconButton
                        disabled={loading}
                        size="small"
                        onClick={handleEditPost}
                        aria-label={editing ? "Cancel edit" : "Edit post"}
                      >
                        {editing ? (
                          <Cancel sx={{ color: iconColor }} />
                        ) : (
                          <Edit sx={{ color: iconColor }} />
                        )}
                      </IconButton>
                      <IconButton
                        disabled={loading}
                        size="small"
                        onClick={handleDeletePost}
                        aria-label={
                          confirm ? "Confirm delete post" : "Delete post"
                        }
                      >
                        {confirm ? (
                          <MsIcon
                            name="check_circle"
                            size={20}
                            color={theme.palette.error.main}
                          />
                        ) : (
                          <DeleteOutline sx={{ color: theme.palette.error.main }} />
                        )}
                      </IconButton>
                    </HorizontalStack>
                  )}
              </Box>
            </HorizontalStack>

            {post.repostOf ? (
              <>
                <Typography variant="caption" color="text.secondary">
                  Reposted
                </Typography>
                <RepostedPost repostOf={post.repostOf} />
              </>
            ) : (
              <>
                <Typography
                  variant="h5"
                  gutterBottom
                  sx={{ overflow: "hidden", mt: 1, maxHeight: 125 }}
                  className="title"
                >
                  {post.title}
                </Typography>

                {preview !== "secondary" &&
                  (editing ? (
                    <ContentUpdateEditor
                      handleSubmit={handleSubmit}
                      originalContent={post.content}
                      markdown
                    />
                  ) : (
                    <Box
                      maxHeight={maxHeight}
                      overflow="hidden"
                      className="content"
                    >
                      <Markdown content={post.content} />
                    </Box>
                  ))}
              </>
            )}

            <HorizontalStack
              sx={{ mt: 2, flexWrap: "wrap", rowGap: 0.5 }}
              spacing={{ xs: 1, sm: 2 }}
            >
              <HorizontalStack spacing={0.5}>
                <MsIcon name="comment" />
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  sx={{ fontWeight: "bold" }}
                >
                  {post.commentCount}
                </Typography>
              </HorizontalStack>
              <HorizontalStack spacing={0.5}>
                <MsIcon name="visibility" />
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  sx={{ fontWeight: "bold" }}
                >
                  {post.viewCount}
                </Typography>
              </HorizontalStack>
              <HorizontalStack
                spacing={0.5}
                onClick={
                  user && !isAuthor && preview !== "secondary"
                    ? handleRepost
                    : undefined
                }
                role={
                  user && !isAuthor && preview !== "secondary"
                    ? "button"
                    : undefined
                }
                tabIndex={
                  user && !isAuthor && preview !== "secondary" ? 0 : undefined
                }
                aria-label={reposted ? "Remove repost" : "Repost"}
                onKeyDown={
                  user && !isAuthor && preview !== "secondary"
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleRepost(e);
                        }
                      }
                    : undefined
                }
                sx={{
                  cursor:
                    user && !isAuthor && preview !== "secondary"
                      ? "pointer"
                      : "default",
                }}
              >
                {reposted ? (
                  <MsIcon
                    name="repeat"
                    color={theme.palette.primary.main}
                  />
                ) : (
                  <MsIcon name="repeat" />
                )}
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  sx={{ fontWeight: "bold" }}
                >
                  {post.repostCount || 0}
                </Typography>
              </HorizontalStack>
              <HorizontalStack
                spacing={0.5}
                onClick={handleShare}
                role="button"
                tabIndex={0}
                aria-label="Share post"
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleShare(e);
                  }
                }}
                sx={{ ml: "auto", cursor: "pointer" }}
                title="Share"
              >
                {shared ? (
                  <MsIcon name="check_circle" color="#2e7d32" />
                ) : (
                  <MsIcon name="share" />
                )}
              </HorizontalStack>
            </HorizontalStack>
          </PostContentBox>
        </HorizontalStack>
      </Box>
    </Card>
  );
};

export default React.memo(PostCard);
