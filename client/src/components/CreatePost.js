import { Button } from "@mui/material";
import React from "react";
import { useNavigate } from "react-router-dom";
import { Plus as Add } from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";

const CreatePost = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <Button
      variant="outlined"
      size="medium"
      onClick={() => navigate("/create")}
      sx={{
        gap: "0.2rem",
        whiteSpace: "nowrap",
      }}
    >
      <Add size={20} style={{ flexShrink: 0 }} />
      <span>{t("common.newPost")}</span>
    </Button>
  );
};

export default CreatePost;
