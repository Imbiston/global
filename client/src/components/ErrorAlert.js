import { Alert } from "@mui/material";
import React from "react";
import { useI18n } from "../helpers/i18n";
import { translateError } from "../helpers/errorMessages";

const ErrorAlert = ({ error }) => {
  const { t } = useI18n();
  if (!error) return null;
  return (
    <Alert
      variant="filled"
      severity="error"
      sx={{ borderRadius: 2, cornerShape: "squircle" }}
    >
      {translateError(t, error)}
    </Alert>
  );
};

export default ErrorAlert;
