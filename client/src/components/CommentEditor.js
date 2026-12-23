import { Button, Card, Stack, TextField, Typography } from "@mui/material";
import { Box } from "@mui/system";
import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { createComment } from "../api/posts";
import { notifyUser } from "../api/notifications";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import ErrorAlert from "./ErrorAlert";
import MarkdownEditor from "./MarkdownEditor";
import ImageUploadButton from "./ImageUploadButton";
import GifPicker from "./GifPicker";
import EmojiPickerButton from "./EmojiPickerButton";
import HorizontalStack from "./util/HorizontalStack";
import UserAvatar from "./UserAvatar";

const CommentEditor = ({
  label,
  comment,
  addComment,
  removeComment,
  replaceComment,
  setReplying,
}) => {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    content: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const params = useParams();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const insertImage = (url, alt = "") => {
    setFormData((f) => {
      const sep = f.content && !f.content.endsWith("\n") ? "\n" : "";
      return { ...f, content: `${f.content}${sep}![${alt}](${url})\n` };
    });
  };

  const insertEmoji = (emoji) => {
    setFormData((f) => ({ ...f, content: (f.content || "") + emoji }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const user = isLoggedIn();
    const content = formData.content.trim();
    if (!user || !content) return;

    const parentId = comment && comment._id;

    // Optimistic: show the comment instantly, confirm with Firebase after
    const tempComment = {
      _id: "temp-" + Date.now(),
      content,
      commenter: {
        _id: user.userId,
        userId: user.userId,
        username: user.username,
      },
      post: { _id: params.id, title: "" },
      parent: parentId || null,
      children: [],
      edited: false,
      createdAt: Date.now(),
      pending: true,
    };

    setFormData({ content: "" });
    setError("");
    setReplying && setReplying(false);
    addComment(tempComment);
    setLoading(true);

    const data = await createComment(
      { content, parentId },
      params,
      user
    );
    setLoading(false);

    if (data.error) {
      removeComment && removeComment(tempComment);
      setError(data.error);
    } else if (replaceComment) {
      replaceComment(tempComment._id, data);
    } else {
      removeComment && removeComment(tempComment);
      addComment(data);
    }

    if (!data.error) {
      const isReply = comment && comment.commenter;
      const recipientUid = isReply
        ? comment.commenter._id
        : comment && (comment.posterId || (comment.poster && comment.poster._id));
      notifyUser(recipientUid, {
        type: isReply ? "reply" : "comment",
        postId: params.id,
        commentId: data._id,
        excerpt: content,
      });
    }
  };

  const handleFocus = (e) => {
    !isLoggedIn() && navigate("/login");
  };

  return (
    <Card
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 0,
      }}
    >
      <Stack spacing={1.5}>
        <Box component="form" onSubmit={handleSubmit}>
          <HorizontalStack spacing={1.5} alignItems="flex-start">
            <UserAvatar
              width={42}
              height={42}
              username={isLoggedIn() && isLoggedIn().username}
            />
            <TextField
              fullWidth
              multiline
              minRows={2}
              maxRows={8}
              required
              name="content"
              placeholder={t("commentEditor.postReply")}
              onChange={handleChange}
              onFocus={handleFocus}
              value={formData.content}
              variant="standard"
              InputProps={{ disableUnderline: true }}
              inputProps={{
                "aria-label": label || t("comment.reply"),
                maxLength: 5000,
              }}
            />
          </HorizontalStack>

          <HorizontalStack
            spacing={1}
            alignItems="center"
            sx={{
              mt: 0.5,
              pl: { xs: 0, sm: "54px" },
              width: "100%",
              justifyContent: "flex-start",
            }}
          >
            <ImageUploadButton onUploaded={insertImage} />
            <GifPicker onSelect={insertImage} />
            <EmojiPickerButton onSelect={insertEmoji} />
            <Box sx={{ flex: 1 }} />
            <Button
              variant="contained"
              type="submit"
              disabled={loading || !formData.content.trim()}
              sx={{ ml: "auto", borderRadius: 999, px: 3 }}
            >
              {loading ? t("comment.replying") : t("comment.reply")}
            </Button>
          </HorizontalStack>

          <ErrorAlert error={error} sx={{ my: 2 }} />
        </Box>
      </Stack>
    </Card>
  );
};

export default CommentEditor;
