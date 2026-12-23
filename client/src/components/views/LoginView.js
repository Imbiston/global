import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import GoogleIcon from "../GoogleIcon";
import Spinner from "../Spinner";
import { Eye, EyeSlash } from "@phosphor-icons/react";
import { login, loginWithGoogle, resetPassword } from "../../api/users";
import ErrorAlert from "../ErrorAlert";
import Logo from "../Logo";
import { fetchProfile, loginUser } from "../../helpers/authHelper";
import { useAntiBot } from "../../helpers/antiBot";
import Copyright from "../Copyright";
import AuthBrandPanel from "../AuthBrandPanel";
import { useI18n } from "../../helpers/i18n";

const LoginView = () => {
  const navigate = useNavigate();
  const { t } = useI18n();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [serverError, setServerError] = useState("");
  const [resetInfo, setResetInfo] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { honeypot, setHoneypot, check } = useAntiBot();
  const togglePassword = () => setShowPassword((v) => !v);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleResetPassword = async () => {
    setResetInfo("");
    setServerError("");
    setResetLoading(true);
    const data = await resetPassword(formData.email);
    setResetLoading(false);
    if (data.error) {
      setServerError(data.error);
    } else {
      setResetInfo(t("login.resetSent"));
    }
  };

  // A member who has not configured their account yet goes to the setup
  // page instead of landing directly in the app.
  const afterLogin = async (data) => {
    loginUser(data);
    const profile = await fetchProfile(data.userId).catch(() => null);
    navigate(profile && profile.onboarded === true ? "/" : "/setup");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loginLoading || googleLoading) return;
    setLoginLoading(true);
    try {
      // Invisible anti-bot check (honeypot + delay + proof of work).
      const bot = await check();
      if (!bot.ok) {
        setServerError(t("authError.botCheck"));
        return;
      }
      const data = await login(formData);
      if (data.error) {
        setServerError(data.error);
      } else {
        await afterLogin(data);
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleGoogle = async () => {
    if (loginLoading || googleLoading) return;
    setServerError("");
    setGoogleLoading(true);
    try {
      const data = await loginWithGoogle();
      if (data.cancelled) {
        // The Google window was closed: tell it clearly and stop the spinner.
        setServerError(t("login.googleCancelled"));
        return;
      }
      if (data.error) {
        setServerError(data.error);
        return;
      }
      await afterLogin(data);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        width: "100%",
        // Clickable text uses the site's blue.
        "& a": { color: "primary.main" },
      }}
    >
      {/* Left half: the login form, centered in its own space */}
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          position: "relative",
          // Centered on both axes, whatever the page size.
          alignItems: "center",
          justifyContent: "center",
          px: { xs: 2, sm: 5 },
          py: 4,
          overflowY: "auto",
        }}
      >
        <Box sx={{ width: "100%", maxWidth: 420, mx: "auto", textAlign: "left" }}>
          <Box
            sx={{
              display: { xs: "block", md: "none" },
              textAlign: "center",
              mb: 2,
            }}
          >
            <Link to="/">
              <Logo height={64} />
            </Link>
          </Box>

          <Stack spacing={0.75} sx={{ mb: 3 }}>
            <Typography
              variant="h2"
              sx={{
                fontFamily: '"Lexend", sans-serif',
                fontWeight: 800,
                lineHeight: 1.1,
                fontSize: { xs: 40, sm: 52, md: 58 },
              }}
            >
              {t("login.title")}
            </Typography>
            <Typography
              variant="h5"
              color="text.secondary"
              sx={{
                fontWeight: 400,
                lineHeight: 1.35,
                fontSize: { xs: 17, sm: 20, md: 22 },
              }}
            >
              {t("login.subtitle")}
            </Typography>
          </Stack>

          <Box
            component="form"
            onSubmit={handleSubmit}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: "16px",
                fontSize: 18,
              },
              "& .MuiOutlinedInput-input": {
                paddingTop: "12px",
                paddingBottom: "12px",
                fontSize: 18,
              },
              "& .MuiInputLabel-root": { fontSize: 19 },
              // No highlight on focus: the outline stays the same.
              "& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline":
                { borderColor: "divider" },
              "& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline":
                { borderColor: "divider", borderWidth: 1 },
              "& .MuiInputLabel-root.Mui-focused": { color: "text.secondary" },
              // No autofill highlight either (saved email / password).
              "& input:-webkit-autofill, & input:-webkit-autofill:hover, & input:-webkit-autofill:focus":
                {
                  WebkitBoxShadow: (theme) =>
                    `0 0 0 1000px ${theme.palette.background.paper} inset`,
                  WebkitTextFillColor: (theme) => theme.palette.text.primary,
                  caretColor: (theme) => theme.palette.text.primary,
                  transition: "background-color 9999s ease-out 0s",
                },
            }}
          >
            <Stack spacing={2}>
              {/* Honeypot: invisible to humans, filled by bots. */}
              <Box
                aria-hidden
                sx={{
                  position: "absolute",
                  left: "-9999px",
                  width: 1,
                  height: 1,
                  overflow: "hidden",
                }}
              >
                <TextField
                  tabIndex={-1}
                  autoComplete="off"
                  label="Website"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </Box>
              <TextField
                label={t("login.email")}
                fullWidth
                autoComplete="email"
                autoFocus
                required
                id="email"
                name="email"
                onChange={handleChange}
              />
              <Box sx={{ position: "relative" }}>
                <TextField
                  label={t("login.password")}
                  fullWidth
                  required
                  id="password"
                  name="password"
                  onChange={handleChange}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="password-anim"
                  sx={{
                    // One single text: only the transition is animated.
                    "& input": {
                      animation: showPassword
                        ? "textIn 0.25s ease"
                        : "dotsIn 0.25s ease",
                    },
                  }}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          disableRipple
                          disableFocusRipple
                          onClick={togglePassword}
                          aria-label={
                            showPassword
                              ? t("login.hidePassword")
                              : t("login.showPassword")
                          }
                          edge="end"
                          sx={{
                            "&:hover, &.Mui-focusVisible": {
                              backgroundColor: "transparent",
                            },
                          }}
                        >
                          {showPassword ? (
                            <EyeSlash size={20} />
                          ) : (
                            <Eye size={20} />
                          )}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
                {/* "Forgot password" set in the bottom border, right side,
                    with a notch like the floating label (same type style). */}
                <Box
                  component="button"
                  type="button"
                  onClick={handleResetPassword}
                  disabled={resetLoading}
                  sx={{
                    position: "absolute",
                    right: 22,
                    bottom: 0,
                    transform: "translateY(50%)",
                    px: 0.75,
                    py: 0,
                    border: 0,
                    cursor: "pointer",
                    // Covers the border behind the text: the notch effect.
                    bgcolor: "background.default",
                    color: "text.secondary",
                    fontFamily: "inherit",
                    fontSize: 14,
                    fontWeight: 400,
                    lineHeight: 1.2,
                    zIndex: 2,
                    "&:hover": { color: "primary.main" },
                    "&:disabled": { cursor: "default", opacity: 0.6 },
                  }}
                >
                  {resetLoading
                    ? t("login.sending")
                    : t("login.forgotPassword")}
                </Box>
              </Box>

              {resetInfo && <Alert severity="info">{resetInfo}</Alert>}
              <ErrorAlert error={serverError} />
              <Button
                type="submit"
                fullWidth
                variant="contained"
                disabled={loginLoading || googleLoading}
                sx={{
                  py: 1.2,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                  minHeight: 44,
                }}
              >
                {loginLoading ? (
                  <Spinner size={22} color="#fff" />
                ) : (
                  t("auth.login")
                )}
              </Button>

              <Divider
                sx={{
                  color: "text.secondary",
                  "&::before, &::after": { borderTopColor: "currentColor" },
                }}
              >
                {t("login.or")}
              </Divider>

              <Button
                fullWidth
                variant="outlined"
                onClick={handleGoogle}
                disabled={loginLoading || googleLoading}
                startIcon={googleLoading ? null : <GoogleIcon size={20} />}
                sx={{
                  py: 1.1,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                  minHeight: 44,
                }}
              >
                {googleLoading ? (
                  <Spinner size={22} />
                ) : (
                  t("login.google")
                )}
              </Button>
            </Stack>
          </Box>

          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ textAlign: "center", mt: 2.5 }}
          >
            {t("login.noAccount")}{" "}
            <Link to="/signup" style={{ fontWeight: 700, color: "#1976d2" }}>
              {t("auth.signup")}
            </Link>
          </Typography>
        </Box>

        {/* Small, discreet copyright in the bottom-left corner */}
        <Box
          sx={{
            position: "absolute",
            bottom: 16,
            left: { xs: 16, sm: 40 },
            "& .MuiTypography-root": {
              fontSize: 11,
              color: "text.disabled",
              lineHeight: 1.2,
            },
          }}
        >
          <Copyright />
        </Box>
      </Box>

      <AuthBrandPanel />
    </Box>
  );
};

export default LoginView;
