import { Button, IconButton, Typography, useTheme } from "@mui/material";
import { Box, compose } from "@mui/system";
import React, { useEffect, useState } from "react";
import {
  XCircle as Cancel,
  Trash as DeleteOutline,
  PencilSimple as Edit,
  ArrowBendUpLeft as Reply,
  Translate,
} from "@phosphor-icons/react";
import { Link, useNavigate } from "react-router-dom";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import CommentEditor from "./CommentEditor";
import ContentDetails from "./ContentDetails";
import HorizontalStack from "./util/HorizontalStack";
import { deleteComment, updateComment } from "../api/posts";
import { translateText } from "../api/translate";
import { stripPostMedia } from "../helpers/postText";
import ContentUpdateEditor from "./ContentUpdateEditor";
import Markdown from "./Markdown";
import Moment from "react-moment";

const Comment = (props) => {
  const theme = useTheme();
  const { t, lang } = useI18n();
  const iconColor = theme.palette.primary.main;
  const { depth, addComment, removeComment, editComment, replaceComment } =
    props;
  const commentData = props.comment;
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [comment, setComment] = useState(commentData);
  const [translation, setTranslation] = useState(null);
  const [translating, setTranslating] = useState(false);
  const user = isLoggedIn();

  const handleTranslate = async () => {
    const text = stripPostMedia(comment.content);
    if (translating || !text) return;
    setTranslating(true);
    const result = await translateText(text, lang);
    setTranslating(false);
    if (result.text) setTranslation(result);
  };

  // Keep local state in sync when the comment object is swapped
  // (e.g. optimistic temp comment replaced by the saved one).
  useEffect(() => {
    setComment(commentData);
  }, [commentData]);
  const isAuthor = user && user.userId === comment.commenter._id;
  const navigate = useNavigate();

  const handleSetReplying = () => {
    if (isLoggedIn()) {
      setReplying(!replying);
    } else {
      navigate("/login");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const content = e.target.content.value;

    setError("");
    const data = await updateComment(comment._id, user, { content });

    if (data && data.error) {
      setError(data.error);
      return;
    }

    const newCommentData = data && data._id ? data : { ...comment, content, edited: true };

    setComment(newCommentData);

    editComment(newCommentData);

    setEditing(false);
  };

  const handleDelete = async () => {
    setError("");
    const data = await deleteComment(comment._id, user);
    if (data && data.error) {
      setError(data.error);
      return;
    }
    removeComment(comment);
  };

  const style = {
    backgroundColor: "transparent",
    borderRadius: 0,
    mb: 0,
    padding: 0,
    borderBottom: 1,
    borderColor: "divider",
  };

  return (
    <Box
      id={"comment-" + comment._id}
      sx={{ ...style, opacity: comment.pending ? 0.6 : 1 }}
    >
      <Box
        sx={{
          pl: theme.spacing(2),
          pt: theme.spacing(1),
          pb: theme.spacing(1),
          pr: 1,
        }}
      >
        {props.profile ? (
          <Box>
            <Typography variant="h6">
              <Link underline="hover" to={"/p/" + comment.post._id}>
                {comment.post.title}
              </Link>
            </Typography>
            <Typography variant="subtitle2" color="text.secondary" gutterBottom>
              <Moment fromNow>{comment.createdAt}</Moment>{" "}
              {comment.edited && <>{t("comment.edited")}</>}
            </Typography>
          </Box>
        ) : (
          <HorizontalStack justifyContent="space-between">
            <HorizontalStack>
              <ContentDetails
                username={comment.commenter.username}
                userId={comment.commenter._id}
                createdAt={comment.createdAt}
                edited={comment.edited}
              />
            </HorizontalStack>
            <HorizontalStack spacing={1}>
              <IconButton
                variant="text"
                size="small"
                onClick={handleSetReplying}
                aria-label={
                  replying ? t("comment.cancelReply") : t("comment.replyToComment")
                }
              >
                {!replying ? (
                  <Reply size={24} color={iconColor} />
                ) : (
                  <Cancel size={24} color={iconColor} />
                )}
              </IconButton>
              {user && (isAuthor || user.isAdmin) && (
                <HorizontalStack spacing={1}>
                  <IconButton
                    variant="text"
                    size="small"
                    onClick={() => setEditing(!editing)}
                    aria-label={
                      editing ? t("postCard.cancelEdit") : t("comment.editComment")
                    }
                  >
                    {editing ? (
                      <Cancel size={24} color={iconColor} />
                    ) : (
                      <Edit size={24} color={iconColor} />
                    )}
                  </IconButton>
                  <IconButton
                    variant="text"
                    size="small"
                    onClick={handleDelete}
                    aria-label={t("comment.deleteComment")}
                  >
                    <DeleteOutline size={24} color={theme.palette.error.main} />
                  </IconButton>
                </HorizontalStack>
              )}
            </HorizontalStack>
          </HorizontalStack>
        )}

        <Box sx={{ mt: 1 }} overflow="hidden">
          {!editing ? (
            <>
              <Markdown content={comment.content} />
              {comment.content && (
                <Box sx={{ mt: 0.25 }}>
                  {translation ? (
                    <Box
                      sx={{
                        p: 1,
                        borderRadius: 2,
                        cornerShape: "squircle",
                        bgcolor: "action.hover",
                      }}
                    >
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 0.5,
                          mb: 0.25,
                          fontWeight: 700,
                        }}
                      >
                        <Translate size={12} />
                        {t("post.translatedInto", {
                          lang: lang === "fr" ? "Français" : "English",
                        })}
                      </Typography>
                      <Markdown content={translation.text} />
                      <Box
                        component="button"
                        type="button"
                        onClick={() => setTranslation(null)}
                        sx={{
                          border: 0,
                          p: 0,
                          bgcolor: "transparent",
                          cursor: "pointer",
                          fontFamily: "inherit",
                          fontSize: 11,
                          fontWeight: 700,
                          color: "primary.main",
                          mt: 0.5,
                        }}
                      >
                        {t("post.hideTranslation")}
                      </Box>
                    </Box>
                  ) : (
                    <Box
                      component="button"
                      type="button"
                      disabled={translating}
                      onClick={handleTranslate}
                      sx={{
                        border: 0,
                        p: 0,
                        bgcolor: "transparent",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        fontSize: 11,
                        fontWeight: 700,
                        color: "text.secondary",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.5,
                      }}
                    >
                      <Translate size={12} />
                      {translating
                        ? t("post.translating")
                        : t("post.translate")}
                    </Box>
                  )}
                </Box>
              )}
            </>
          ) : (
            <ContentUpdateEditor
              handleSubmit={handleSubmit}
              originalContent={comment.content}
              markdown
            />
          )}

          {error && (
            <Typography color="error" variant="body2" sx={{ mt: 1 }}>
              {error}
            </Typography>
          )}

          {replying && (
            <Box sx={{ mt: 2 }}>
              <CommentEditor
                comment={comment}
                addComment={addComment}
                removeComment={removeComment}
                replaceComment={replaceComment}
                setReplying={setReplying}
                label={t("comment.thoughtsOnComment")}
              />
            </Box>
          )}
          {comment.children && (
            <Box sx={{ pt: theme.spacing(2) }}>
              {comment.children.map((reply, i) => (
                <Comment
                  key={reply._id}
                  comment={reply}
                  depth={depth + 1}
                  addComment={addComment}
                  removeComment={removeComment}
                  editComment={editComment}
                  replaceComment={replaceComment}
                />
              ))}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default React.memo(Comment);
