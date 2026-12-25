import {
  Box,
  Button,
  Divider,
  IconButton,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useState } from "react";
import { signup, loginWithGoogle } from "../../api/users";
import { auth } from "../../firebase";
import { fetchProfile, loginUser } from "../../helpers/authHelper";
import { AFTER_VERIFY_KEY } from "../EmailVerificationGate";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import Copyright from "../Copyright";
import ErrorAlert from "../ErrorAlert";
import Logo from "../Logo";
import AuthBrandPanel from "../AuthBrandPanel";
import GoogleIcon from "../GoogleIcon";
import { EyeSlash, Eye } from "@phosphor-icons/react";
import { isLength, isEmail } from "validator";
import { useI18n } from "../../helpers/i18n";
import { useAntiBot } from "../../helpers/antiBot";

const SignupView = () => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [serverError, setServerError] = useState("");
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const { honeypot, setHoneypot, check } = useAntiBot();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const errors = validate();
    if (Object.keys(errors).length !== 0) return;

    // Invisible anti-bot check (honeypot + delay + proof of work).
    const bot = await check();
    if (!bot.ok) {
      setServerError(t("authError.botCheck"));
      return;
    }

    // The legal notice under the form states the acceptance: no checkbox.
    const data = await signup({
      ...formData,
      acceptedTerms: true,
      ageConfirmed: true,
    });

    if (data.error) {
      setServerError(data.error);
    } else {
      loginUser(data);
      // Email verification comes immediately after signup, before setup.
      sessionStorage.setItem(AFTER_VERIFY_KEY, "/setup");
      navigate("/verify-email");
    }
  };

  const handleGoogle = async () => {
    setServerError("");
    const data = await loginWithGoogle();
    if (data.cancelled) return;
    if (data.error) {
      setServerError(data.error);
      return;
    }
    loginUser(data);
    const profile = await fetchProfile(data.userId).catch(() => null);
    const dest = profile && profile.onboarded === true ? "/" : "/setup";
    if (!auth.currentUser || !auth.currentUser.emailVerified) {
      sessionStorage.setItem(AFTER_VERIFY_KEY, dest);
      navigate("/verify-email");
    } else {
      navigate(dest);
    }
  };

  const validate = () => {
    const errors = {};

    if (!isLength(formData.password, { min: 8 })) {
      errors.password = t("signup.passwordShort");
    }

    if (!isEmail(formData.email)) {
      errors.email = t("signup.emailInvalid");
    }

    setErrors(errors);

    return errors;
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
      {/* Left half: the signup form, centered in its own space */}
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
        <Box sx={{ width: "100%", maxWidth: 420, mx: "auto" }}>
          <Box
            sx={{
              display: { xs: "block", md: "none" },
              textAlign: "center",
              mb: 2,
            }}
          >
            <RouterLink to="/">
              <Logo height={64} />
            </RouterLink>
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
              {t("signup.title")}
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
              {t("signup.subtitle")}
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
                label={t("signup.email")}
                autoFocus
                fullWidth
                autoComplete="email"
                required
                id="email"
                name="email"
                onChange={handleChange}
                error={errors.email !== undefined}
                helperText={errors.email}
              />
              <TextField
                label={t("signup.password")}
                fullWidth
                required
                autoComplete="new-password"
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                onChange={handleChange}
                error={errors.password !== undefined}
                helperText={errors.password}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        disableRipple
                        disableFocusRipple
                        onClick={() => setShowPassword((v) => !v)}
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

              {/* Legal notice instead of checkboxes: signing up means
                  accepting it. */}
              <Typography variant="caption" color="text.secondary">
                {t("signup.legalPrefix")}{" "}
                <Link component={RouterLink} to="/terms">
                  {t("signup.termsLink")}
                </Link>{" "}
                {t("signup.andThe")}{" "}
                <Link component={RouterLink} to="/privacy">
                  {t("signup.privacyLink")}
                </Link>
                . {t("signup.ageShort")}
              </Typography>

              <ErrorAlert error={serverError} />

              <Button
                type="submit"
                fullWidth
                variant="contained"
                sx={{
                  py: 1.2,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                }}
              >
                {t("auth.signup")}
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
                startIcon={<GoogleIcon size={20} />}
                sx={{
                  py: 1.1,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                }}
              >
                {t("signup.google")}
              </Button>
            </Stack>
          </Box>

          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ textAlign: "center", mt: 2.5 }}
          >
            {t("signup.haveAccount")}{" "}
            <Link
              component={RouterLink}
              to="/login"
              sx={{ fontWeight: 700, color: "#1976d2" }}
            >
              {t("auth.login")}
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

export default SignupView;
