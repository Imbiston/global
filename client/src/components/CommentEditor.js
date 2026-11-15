import { Button, Card, Stack, TextField, Typography } from "@mui/material";
import { Box } from "@mui/system";
import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { createComment } from "../api/posts";
import { isLoggedIn } from "../helpers/authHelper";
import ErrorAlert from "./ErrorAlert";
import MarkdownEditor from "./MarkdownEditor";
import MarkdownHelp from "./MarkdownHelp";
import ImageUploadButton from "./ImageUploadButton";
import GifPicker from "./GifPicker";
import HorizontalStack from "./util/HorizontalStack";

const CommentEditor = ({
  label,
  comment,
  addComment,
  removeComment,
  replaceComment,
  setReplying,
}) => {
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

  const insertImage = (url) => {
    setFormData((f) => {
      const sep = f.content && !f.content.endsWith("\n") ? "\n" : "";
      return { ...f, content: `${f.content}${sep}![](${url})\n` };
    });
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
  };

  const handleFocus = (e) => {
    !isLoggedIn() && navigate("/login");
  };

  return (
    <Card>
      <Stack spacing={2}>
        <HorizontalStack justifyContent="space-between">
          <Typography variant="h5">
            {comment ? <>Reply</> : <>Comment</>}
          </Typography>
          <HorizontalStack spacing={1} alignItems="center">
            <Typography>
              <MarkdownHelp />
            </Typography>
            <ImageUploadButton onUploaded={insertImage} />
            <GifPicker onSelect={insertImage} />
          </HorizontalStack>
        </HorizontalStack>

        <Box component="form" onSubmit={handleSubmit}>
          <MarkdownEditor
            fullWidth
            label={label}
            rows={5}
            required
            name="content"
            sx={{
              backgroundColor: "white",
            }}
            onChange={handleChange}
            onFocus={handleFocus}
            value={formData.content}
          />

          <ErrorAlert error={error} sx={{ my: 4 }} />
          <Button
            variant="outlined"
            type="submit"
            fullWidth
            disabled={loading}
            sx={{
              backgroundColor: "white",
              mt: 2,
            }}
          >
            {loading ? <div>Submitting</div> : <div>Submit</div>}
          </Button>
        </Box>
      </Stack>
    </Card>
  );
};

export default CommentEditor;
