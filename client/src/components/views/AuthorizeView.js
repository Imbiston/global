import { Alert, Box, Button, Card, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { get, ref } from "firebase/database";
import { db } from "../../firebase";
import { isLoggedIn } from "../../helpers/authHelper";
import { useI18n } from "../../helpers/i18n";
import UserAvatar from "../UserAvatar";

// Consent page of a "Sign in with Global" URL:
// /authorize?client_id=…&redirect_uri=…&state=…&code_challenge=…&scope=profile:read
// It shows the project name and avatar of the developer app. The token
// exchange is not open yet (beta), so nothing is approved for now.
const AuthorizeView = () => {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const user = isLoggedIn();
  const clientId = params.get("client_id") || "";
  const scope = params.get("scope") || "profile:read";
  const [app, setApp] = useState(undefined);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!clientId) {
      setApp(null);
      return;
    }
    get(ref(db, "postit/devProgram/apps/" + clientId))
      .then((snap) => setApp(snap.exists() ? snap.val() : null))
      .catch(() => setApp(null));
  }, [clientId]);

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        bgcolor: "background.default",
      }}
    >
      <Card
        sx={{
          p: 3,
          width: "100%",
          maxWidth: 420,
          borderRadius: "16px",
          cornerShape: "squircle",
        }}
      >
        {app === undefined ? (
          <Typography color="text.secondary">…</Typography>
        ) : !app ? (
          <Alert severity="error">{t("authorize.unknownApp")}</Alert>
        ) : (
          <Stack spacing={2} alignItems="center" sx={{ textAlign: "center" }}>
            <UserAvatar username={app.name || "dev"} width={72} height={72} />
            <Typography variant="h5" sx={{ fontWeight: 800 }}>
              {app.name}
            </Typography>
            <Typography color="text.secondary">
              {t("authorize.wantsAccess")}
            </Typography>
            <Box
              sx={{
                p: 1,
                width: "100%",
                borderRadius: 2,
                cornerShape: "squircle",
                bgcolor: "action.hover",
              }}
            >
              <Typography variant="caption" color="text.secondary">
                {t("authorize.scope")} : <b>{scope}</b>
              </Typography>
            </Box>

            {user ? (
              <Stack direction="row" spacing={1} alignItems="center">
                <UserAvatar username={user.username} width={28} height={28} />
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  @{user.username}
                </Typography>
              </Stack>
            ) : (
              <Button
                component={RouterLink}
                to="/login"
                variant="contained"
                sx={{ borderRadius: 999, textTransform: "none" }}
              >
                {t("auth.login")}
              </Button>
            )}

            {notice && (
              <Alert severity="info" sx={{ width: "100%" }}>
                {notice}
              </Alert>
            )}

            <Stack direction="row" spacing={1} sx={{ width: "100%" }}>
              <Button
                fullWidth
                variant="outlined"
                onClick={() => {
                  if (window.history.length > 1) window.history.back();
                  else window.location.href = "/";
                }}
                sx={{ borderRadius: 999, textTransform: "none" }}
              >
                {t("authorize.cancel")}
              </Button>
              <Button
                fullWidth
                variant="contained"
                disabled={!user}
                onClick={() => setNotice(t("developer.comingSoon"))}
                sx={{ borderRadius: 999, textTransform: "none" }}
              >
                {t("authorize.continue")}
              </Button>
            </Stack>
          </Stack>
        )}
      </Card>
    </Box>
  );
};

export default AuthorizeView;
