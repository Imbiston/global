import { Typography } from "@mui/material";
import React from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../helpers/i18n";

const Copyright = () => {
  const { t } = useI18n();
  return (
    <Typography variant="subtitle1" color="text.secondary">
      {t("copyright.text")}{" "}
      <Link to="/" color="inherit">
        Global
      </Link>
    </Typography>
  );
};

export default Copyright;
