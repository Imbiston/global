import { Stack, Typography } from "@mui/material";
import { Box } from "@mui/system";
import React, { useEffect, useState } from "react";
import Comment from "./Comment";
import Loading from "./Loading";
import { getComments } from "../api/posts";
import { useI18n } from "../helpers/i18n";
import { useParams } from "react-router-dom";
import CommentEditor from "./CommentEditor";
import { CommentFeedSkeleton } from "./SkeletonLoader";

const Comments = () => {
  const { t } = useI18n();
  const [comments, setComments] = useState(null);
  const [rerender, setRerender] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const params = useParams();

  const fetchComments = async () => {
    const data = await getComments(params);
    if (data.error) {
      setError(t("comment.fetchFailed"));
    } else {
      setComments(data);
    }
  };

  useEffect(() => {
    fetchComments();
  }, []);

  // Deep link from a notification: scroll to the referenced comment once
  // the comments are rendered.
  useEffect(() => {
    if (!comments) return;
    const id = (window.location.hash || "").replace(/^#/, "");
    if (!id) return;
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [comments]);

  const findComment = (id) => {
    const stack = [...comments];

    while (stack.length > 0) {
      const comment = stack.pop();
      if (comment._id === id) return comment;
      if (comment.children) stack.push(...comment.children);
    }

    return null;
  };

  const removeComment = (removedComment) => {
    if (removedComment.parent) {
      const parentComment = findComment(removedComment.parent);
      if (!parentComment) {
        fetchComments();
        return;
      }
      parentComment.children = parentComment.children.filter(
        (comment) => comment._id !== removedComment._id
      );
      setRerender(!rerender);
    } else {
      setComments(
        comments.filter((comment) => comment._id !== removedComment._id)
      );
    }
  };

  const editComment = (editedComment) => {
    if (editedComment.parent) {
      const parentComment = findComment(editedComment.parent);
      if (!parentComment) {
        fetchComments();
        return;
      }
      for (let i = 0; i < parentComment.children.length; i++) {
        if (parentComment.children[i]._id === editedComment._id) {
          parentComment.children[i] = editedComment;
        }
      }
    } else {
      for (let i = 0; i < comments.length; i++) {
        if (comments[i]._id === editedComment._id) {
          comments[i] = editedComment;
        }
      }
      setRerender(!rerender);
    }
  };

  const replaceComment = (tempId, realComment) => {
    const replaceIn = (nodes) =>
      (nodes || []).map((c) => {
        if (c._id === tempId) return realComment;
        if (c.children && c.children.length) {
          return { ...c, children: replaceIn(c.children) };
        }
        return c;
      });
    setComments((prev) => replaceIn(prev));
  };

  const addComment = (comment) => {
    if (comment.parent) {
      const parentComment = findComment(comment.parent);
      if (!parentComment) {
        fetchComments();
        return;
      }
      parentComment.children = [comment, ...parentComment.children];

      setRerender(!rerender);
    } else {
      setComments([comment, ...comments]);
    }
  };

  return comments ? (
    <Stack spacing={2}>
      <CommentEditor
        addComment={addComment}
        removeComment={removeComment}
        replaceComment={replaceComment}
        label={t("comment.thoughtsOnPost")}
      />

      {comments.length > 0 ? (
        <Box pb={4}>
          {comments.map((comment, i) => (
            <Comment
              addComment={addComment}
              removeComment={removeComment}
              editComment={editComment}
              replaceComment={replaceComment}
              comment={comment}
              key={comment._id}
              depth={0}
            />
          ))}
          {loading && <Loading size={22} minHeight={60} />}
        </Box>
      ) : (
        <Box
          display="flex"
          justifyContent="center"
          textAlign="center"
          paddingY={3}
        >
          <Box>
            <Typography variant="h5" color="text.secondary" gutterBottom>
              {t("comment.noneEllipsis")}
            </Typography>
            <Typography variant="body" color="text.secondary">
              {t("comment.beFirst")}
            </Typography>
          </Box>
        </Box>
      )}
    </Stack>
  ) : (
    <CommentFeedSkeleton />
  );
};

export default Comments;
