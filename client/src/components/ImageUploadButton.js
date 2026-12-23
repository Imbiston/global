import {
  CircularProgress,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import { Image as ImageIcon } from "@phosphor-icons/react";
import React, { useRef, useState } from "react";
import { uploadPostImage } from "../api/images";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import { useNavigate } from "react-router-dom";

const MAX_SIZE = 10 * 1024 * 1024; // 10 MB source file

// Image upload button: picks a file, compresses it and stores it in the
// RTDB (free tier — no Firebase Storage), then calls onUploaded(url).
const ImageUploadButton = ({ onUploaded, size = 20 }) => {
  const { t } = useI18n();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const navigate = useNavigate();

  const handleFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;

    const user = isLoggedIn();
    if (!user) {
      navigate("/login");
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError(t("upload.mustBeImage"));
      return;
    }
    if (file.size > MAX_SIZE) {
      setError(t("upload.tooLarge"));
      return;
    }

    setUploading(true);
    setError("");
    try {
      const result = await uploadPostImage(file);
      if (result.error) {
        setError(result.error);
      } else {
        // No alt text: just insert the image.
        onUploaded(result.url, "");
      }
    } catch (err) {
      console.log(err);
      setError(t("upload.failed"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handleFile}
      />
      <Tooltip title={t("upload.add")} arrow>
        <span>
          <IconButton
            size="small"
            disabled={uploading}
            onClick={() => inputRef.current && inputRef.current.click()}
            aria-label={t("upload.add")}
          >
            {uploading ? (
              <CircularProgress size={size} />
            ) : (
              <ImageIcon size={size} />
            )}
          </IconButton>
        </span>
      </Tooltip>
      {error && (
        <Typography variant="caption" color="error">
          {error}
        </Typography>
      )}
    </span>
  );
};

export default ImageUploadButton;
