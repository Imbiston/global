import {
  Alert,
  Box,
  Button,
  Card,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { get, ref } from "firebase/database";
import { db } from "../../firebase";
import { isLoggedIn, loginUser } from "../../helpers/authHelper";
import { login } from "../../api/users";
import { useI18n } from "../../helpers/i18n";
import UserAvatar from "../UserAvatar";

// Consent page of a "Sign in with Global" URL:
// /authorize?client_id=…&redirect_uri=…&state=…&code_challenge=…&scope=profile:read
// Shows the developer project on the left, linked by a dotted line to the
// member's profile on the right. The member can log in, then accept or
// refuse. The token exchange is not open yet (beta).
const AuthorizeView = () => {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const clientId = params.get("client_id") || "";
  const scope = params.get("scope") || "profile:read";
  const redirectUri = params.get("redirect_uri") || "";
  const state = params.get("state") || "";

  const [app, setApp] = useState(undefined);
  const [member, setMember] = useState(() => isLoggedIn());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState("");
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

  // Only a normal http(s) redirect can be followed.
  const safeRedirect = (() => {
    try {
      const url = new URL(redirectUri);
      return url.protocol === "http:" || url.protocol === "https:"
        ? url
        : null;
    } catch (e) {
      return null;
    }
  })();

  let appHost = "";
  try {
    appHost = safeRedirect ? safeRedirect.host : "";
  } catch (e) {
    appHost = "";
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    if (loggingIn) return;
    setLoginError("");
    setLoggingIn(true);
    const data = await login({ email, password });
    setLoggingIn(false);
    if (data.error) {
      setLoginError(data.error);
      return;
    }
    loginUser(data);
    setMember(data);
  };

  const refuse = () => {
    if (safeRedirect) {
      const url = new URL(safeRedirect.href);
      url.searchParams.set("error", "access_denied");
      if (state) url.searchParams.set("state", state);
      window.location.href = url.toString();
      return;
    }
    if (window.history.length > 1) window.history.back();
    else window.location.href = "/";
  };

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
          maxWidth: 460,
          borderRadius: "16px",
          cornerShape: "squircle",
        }}
      >
        {app === undefined ? (
          <Typography color="text.secondary">…</Typography>
        ) : !app ? (
          <Alert severity="error">{t("authorize.unknownApp")}</Alert>
        ) : (
          <Stack spacing={2.5}>
            {/* App on the left, member on the right, linked by dots */}
            <Stack direction="row" alignItems="center" spacing={1}>
              <Stack
                spacing={0.5}
                alignItems="center"
                sx={{ width: 90, flexShrink: 0 }}
              >
                <UserAvatar username={app.name || "dev"} width={56} height={56} />
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ maxWidth: "100%", fontWeight: 700 }}
                >
                  {app.name}
                </Typography>
              </Stack>

              <Box
                sx={{
                  flex: 1,
                  minWidth: 0,
                  borderTop: "2px dotted",
                  borderColor: "divider",
                  mx: 0.5,
                }}
              />

              <Stack
                spacing={0.5}
                alignItems="center"
                sx={{ width: 90, flexShrink: 0 }}
              >
                {member ? (
                  <>
                    <UserAvatar
                      username={member.username}
                      width={56}
                      height={56}
                    />
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{ maxWidth: "100%", fontWeight: 700 }}
                    >
                      @{member.username}
                    </Typography>
                  </>
                ) : (
                  <>
                    <UserAvatar username="?" width={56} height={56} />
                    <Typography variant="caption" color="text.secondary">
                      {t("authorize.notConnected")}
                    </Typography>
                  </>
                )}
              </Stack>
            </Stack>

            <Box sx={{ textAlign: "center" }}>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                {app.name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t("authorize.wantsAccess")}
                {appHost ? ` (${appHost})` : ""}
              </Typography>
            </Box>

            <Box
              sx={{
                p: 1.25,
                borderRadius: 2,
                cornerShape: "squircle",
                bgcolor: "action.hover",
              }}
            >
              <Typography variant="caption" color="text.secondary">
                {t("authorize.scope")}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {scope}
              </Typography>
            </Box>

            {!member && (
              <Box component="form" onSubmit={handleLogin}>
                <Stack spacing={1.25}>
                  <TextField
                    size="small"
                    fullWidth
                    label={t("login.email")}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                  />
                  <TextField
                    size="small"
                    fullWidth
                    type="password"
                    label={t("login.password")}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  {loginError && (
                    <Typography variant="caption" color="error">
                      {loginError}
                    </Typography>
                  )}
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={loggingIn || !email || !password}
                    sx={{ borderRadius: 999, textTransform: "none" }}
                  >
                    {loggingIn ? t("login.sending") : t("auth.login")}
                  </Button>
                </Stack>
              </Box>
            )}

            {notice && <Alert severity="info">{notice}</Alert>}

            <Stack direction="row" spacing={1}>
              <Button
                fullWidth
                variant="outlined"
                onClick={refuse}
                sx={{ borderRadius: 999, textTransform: "none" }}
              >
                {t("authorize.cancel")}
              </Button>
              <Button
                fullWidth
                variant="contained"
                disabled={!member}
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
