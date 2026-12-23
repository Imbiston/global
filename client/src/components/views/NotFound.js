import { Button, Card, Container, Stack, Typography } from "@mui/material";
import React from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../Navbar";
import { useI18n } from "../../helpers/i18n";

const NotFound = () => {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <Container component="main">
      <Navbar />
      <Card sx={{ my: 3 }}>
        <Stack spacing={2} alignItems="center" sx={{ py: 6, textAlign: "center" }}>
          <Typography variant="h2" sx={{ fontWeight: 800 }}>
            404
          </Typography>
          <Typography variant="h6">{t("notFound.title")}</Typography>
          <Typography color="text.secondary">
            {t("notFound.description")}
          </Typography>
          <Button variant="contained" onClick={() => navigate("/")}>
            {t("notFound.backHome")}
          </Button>
        </Stack>
      </Card>
    </Container>
  );
};

export default NotFound;
