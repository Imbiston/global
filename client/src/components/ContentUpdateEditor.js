import { Box, Button, Stack, TextField } from "@mui/material";
import React, { useState } from "react";
import { useI18n } from "../helpers/i18n";
import MarkdownEditor from "./MarkdownEditor";

const ContentUpdateEditor = (props) => {
  const { t } = useI18n();
  const [content, setContent] = useState(props.originalContent);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    setContent(e.target.value);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const content = e.target.content.value;
    let error = null;

    if (props.validate) {
      error = props.validate(content);
    }

    if (error && error.length !== 0) {
      setError(error);
    } else {
      props.handleSubmit(e);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Stack>
        {props.markdown ? (
          <MarkdownEditor
            value={content}
            fullWidth
            margin="normal"
            name="content"
            onChange={handleChange}
            error={error.length !== 0}
            helperText={error}
            rows={8}
            inputProps={{ maxLength: 20000 }}
          />
        ) : (
          <TextField
            value={content}
            fullWidth
            margin="normal"
            name="content"
            onChange={handleChange}
            error={error.length !== 0}
            helperText={error}
            multiline
            inputProps={{ maxLength: 20000 }}
          />
        )}
        <Button
          type="submit"
          variant="outlined"
          sx={{ mt: 1 }}
        >
          {t("comment.update")}
        </Button>
      </Stack>
    </Box>
  );
};

export default ContentUpdateEditor;
