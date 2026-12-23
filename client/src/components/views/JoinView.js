import { Container, Typography } from "@mui/material";
import React, { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { rememberInvite } from "../../api/invites";
import { useI18n } from "../../helpers/i18n";

// /join/<code> - remembers who invited the visitor, then sends them to
// sign up. The attribution itself will be used by the referral system.
const JoinView = () => {
  const { t } = useI18n();
  const { code } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    if (code) rememberInvite(code);
    navigate("/signup", { replace: true });
  }, [code, navigate]);

  return (
    <Container component="main" sx={{ py: 8, textAlign: "center" }}>
      <Typography color="text.secondary">
        {t("join.redirecting")}
      </Typography>
    </Container>
  );
};

export default JoinView;
