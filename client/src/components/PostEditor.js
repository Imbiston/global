import {
  Button,
  Card,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import { Box } from "@mui/system";
import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPost } from "../api/posts";
import EmojiPickerButton from "./EmojiPickerButton";
import ErrorAlert from "./ErrorAlert";
import MarkdownEditor from "./MarkdownEditor";
import ImageUploadButton from "./ImageUploadButton";
import GifPicker from "./GifPicker";
import { isLoggedIn } from "../helpers/authHelper";
import HorizontalStack from "./util/HorizontalStack";
import UserAvatar from "./UserAvatar";
import { useI18n } from "../helpers/i18n";

const PostEditor = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    content: "",
  });

  const [serverError, setServerError] = useState("");
  const [errors, setErrors] = useState({});
  const user = isLoggedIn();
  const contentRef = useRef(null);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    const errors = validate();
    setErrors(errors);
  };

  const insertImage = (url, alt = "") => {
    setFormData((f) => {
      const sep = f.content && !f.content.endsWith("\n") ? "\n" : "";
      return { ...f, content: `${f.content}${sep}![${alt}](${url})\n` };
    });
  };

  // Insert emoji at the caret position inside the markdown editor
  const insertEmoji = (emoji) => {
    const el = contentRef.current;
    const content = formData.content || "";
    const start = el ? el.selectionStart : content.length;
    const end = el ? el.selectionEnd : content.length;
    const next = content.slice(0, start) + emoji + content.slice(end);
    setFormData({ ...formData, content: next });
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setLoading(true);
    const data = await createPost(formData, isLoggedIn());
    setLoading(false);
    if (data && data.error) {
      setServerError(data.error);
    } else {
      navigate("/p/" + data._id);
    }
  };

  const validate = () => {
    const errors = {};

    return errors;
  };

  return (
    <Card>
      <Stack spacing={1}>
        {user && (
          <HorizontalStack spacing={2}>
            <UserAvatar width={50} height={50} username={user.username} />
            <Typography variant="h5">
              {t("postEditor.prompt", { username: user.username })}
            </Typography>
          </HorizontalStack>
        )}

        <HorizontalStack spacing={2} alignItems="center">
          <Typography>
            
          </Typography>
          <ImageUploadButton onUploaded={insertImage} />
          <GifPicker onSelect={insertImage} />
          <EmojiPickerButton onSelect={insertEmoji} />
        </HorizontalStack>

        <Box component="form" onSubmit={handleSubmit}>
          <MarkdownEditor
            ref={contentRef}
            fullWidth
            label={t("postEditor.description")}
            rows={10}
            name="content"
            margin="normal"
            onChange={handleChange}
            error={errors.content !== undefined}
            helperText={errors.content}
            required
            value={formData.content}
          />
          <ErrorAlert error={serverError} />
          <Button
            variant="contained"
            type="submit"
            disabled={loading}
            sx={{
              mt: 2,
              display: "block",
              ml: "auto",
              borderRadius: 999,
              px: 3,
            }}
          >
            {loading ? <>{t("postEditor.submitting")}</> : <>{t("postEditor.submit")}</>}
          </Button>
        </Box>
      </Stack>
    </Card>
  );
};

export default PostEditor;
