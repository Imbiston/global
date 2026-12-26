import {
  Alert,
  Box,
  Button,
  Divider,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
} from "firebase/auth";
import { ref, update } from "firebase/database";
import {
  Link as RouterLink,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { auth, db } from "../firebase";
import {
  getVerificationDeadline,
  purgeUnverifiedAccount,
  VERIFY_WINDOW_MS,
} from "../api/users";
import { useI18n } from "../helpers/i18n";
import AuthBrandPanel from "./AuthBrandPanel";
import Loading from "./Loading";
import Logo from "./Logo";

export const AFTER_VERIFY_KEY = "Global:afterVerify";

const formatRemaining = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};

// Waiting screen shown right after signup (and to any signed-in account whose
// email is not verified yet). Same two-column layout as login/signup:
// verification request on the left, blue brand panel on the right.
// It polls Firebase so the app unlocks by itself once the link is clicked,
// then forces a fresh ID token so the database rules see email_verified = true.
export const VerifyEmailScreen = ({ onVerified, onExpired, expired = false }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState("info");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [deadline, setDeadline] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [authUser, setAuthUser] = useState(() => auth.currentUser);
  const purgingRef = useRef(false);
  const autoSentRef = useRef("");
  const onVerifiedRef = useRef(onVerified);
  const onExpiredRef = useRef(onExpired);
  onVerifiedRef.current = onVerified;
  onExpiredRef.current = onExpired;

  // Track the signed-in user reactively so a brief auth-state race can never
  // leave this screen without an address, a deadline or a verification send.
  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setEmail((user && user.email) || "");
      if (user && !user.emailVerified && user.metadata) {
        const created = Date.parse(user.metadata.creationTime);
        if (Number.isFinite(created)) {
          setDeadline((d) => d || created + VERIFY_WINDOW_MS);
        }
      }
    });
  }, []);

  const sendVerification = useCallback(async () => {
    const current = authUser || auth.currentUser;
    if (!current || current.emailVerified || !current.email) return;
    setBusy(true);
    setMessage("");
    try {
      await sendEmailVerification(current, {
        // Always return to the live site, even if tested on localhost.
        url: "https://glo-bal.vercel.app/",
      });
      setSeverity("info");
      setMessage(t("emailGate.sent"));
      setCooldown(60);
    } catch (err) {
      setSeverity("warning");
      setMessage(
        err && err.code === "auth/too-many-requests"
          ? t("emailGate.tooManyAttempts")
          : t("emailGate.sendError")
      );
      if (err && err.code === "auth/too-many-requests") setCooldown(60);
    } finally {
      setBusy(false);
    }
  }, [authUser, t]);

  // Send (or resend) the email as soon as this screen appears, and surface
  // any Firebase error instead of failing silently.
  useEffect(() => {
    if (expired || !authUser || authUser.emailVerified) return;
    const key = authUser.uid;
    if (autoSentRef.current === key) return;
    autoSentRef.current = key;
    sendVerification();
  }, [expired, authUser, sendVerification]);

  useEffect(() => {
    if (!cooldown) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!authUser) return undefined;
    let cancelled = false;
    let cachedDeadline = null;
    const check = async () => {
      // Avoid needless Firebase requests (and extension noise) in background tabs.
      if (document.visibilityState === "hidden") return;
      const user = auth.currentUser || authUser;
      if (!user || cancelled) return;
      try {
        await user.reload();
      } catch (e) {
        return;
      }
      if (cancelled) return;
      if (user.emailVerified) {
        // Refresh the token: rules check auth.token.email_verified.
        await user.getIdToken(true).catch(() => {});
        // The address is confirmed: free the profile from the 24h deadline.
        await update(ref(db, `profils/${user.uid}`), {
          emailVerified: true,
          verificationExpiresAt: null,
        }).catch(() => {});
        if (!cancelled) {
          const dest = sessionStorage.getItem(AFTER_VERIFY_KEY) || "/setup";
          sessionStorage.removeItem(AFTER_VERIFY_KEY);
          onVerifiedRef.current?.(dest);
        }
        return;
      }

      if (cachedDeadline === null) {
        cachedDeadline = await getVerificationDeadline(user);
        if (!cachedDeadline && user.metadata) {
          const created = Date.parse(user.metadata.creationTime);
          if (Number.isFinite(created)) cachedDeadline = created + VERIFY_WINDOW_MS;
        }
      }
      if (cancelled) return;
      setDeadline(cachedDeadline);
      if (cachedDeadline && Date.now() >= cachedDeadline && !purgingRef.current) {
        purgingRef.current = true;
        onExpiredRef.current?.();
        await purgeUnverifiedAccount();
      }
    };
    check();
    const interval = setInterval(check, 10000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authUser]);

  const resend = sendVerification;

  const logout = async () => {
    try {
      await signOut(auth);
    } finally {
      localStorage.removeItem("user");
      sessionStorage.removeItem(AFTER_VERIFY_KEY);
    }
  };

  const remaining = deadline ? Math.max(0, deadline - now) : null;
  const urgent = remaining !== null && remaining < 60 * 60 * 1000;

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        width: "100%",
        "& a": { color: "primary.main" },
      }}
    >
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          position: "relative",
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
                fontSize: { xs: 34, sm: 44, md: 50 },
              }}
            >
              {expired ? t("emailGate.expiredTitle") : t("emailGate.title")}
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
              {expired
                ? t("emailGate.expiredDesc")
                : t("emailGate.sentSubtitle")}
            </Typography>
          </Stack>

          {!expired && (
            <Stack spacing={2}>
              <Typography variant="body1" sx={{ fontSize: 17 }}>
                {t("emailGate.targetAddress")}{" "}
                <b>{email || t("emailGate.yourAddress")}</b>.{" "}
                {t("emailGate.unlockHint")}
              </Typography>

              {remaining !== null && (
                <Alert severity={urgent ? "warning" : "info"}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t("emailGate.deadlineHint")}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: 800, fontVariantNumeric: "tabular-nums" }}
                  >
                    {t("emailGate.expiresIn", {
                      time: formatRemaining(remaining),
                    })}
                  </Typography>
                </Alert>
              )}

              {message && <Alert severity={severity}>{message}</Alert>}

              <Button
                fullWidth
                variant="contained"
                onClick={resend}
                disabled={busy || cooldown > 0}
                sx={{
                  py: 1.2,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                }}
              >
                {cooldown > 0
                  ? t("emailGate.resendIn", { seconds: cooldown })
                  : t("emailGate.resend")}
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
                onClick={logout}
                disabled={busy}
                sx={{
                  py: 1.1,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                }}
              >
                {t("emailGate.useAnotherAccount")}
              </Button>
            </Stack>
          )}

          {expired && (
            <Stack spacing={2}>
              <Button
                fullWidth
                variant="contained"
                component={RouterLink}
                to="/signup"
                sx={{
                  py: 1.2,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                }}
              >
                {t("auth.signup")}
              </Button>
              <Button
                fullWidth
                variant="outlined"
                component={RouterLink}
                to="/login"
                sx={{
                  py: 1.1,
                  borderRadius: 999,
                  fontWeight: 700,
                  textTransform: "none",
                }}
              >
                {t("auth.login")}
              </Button>
            </Stack>
          )}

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
        </Box>
      </Box>

      <AuthBrandPanel />
    </Box>
  );
};

// Blocks every route while the signed-in account has an unverified email.
const EmailVerificationGate = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState("checking");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setState((s) => (s === "expired" ? s : "ok"));
        return;
      }
      await user.reload().catch(() => {});
      setState(user.emailVerified ? "ok" : "unverified");
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (state !== "unverified" || location.pathname === "/verify-email") return;
    sessionStorage.setItem(
      AFTER_VERIFY_KEY,
      location.pathname + location.search || "/setup"
    );
    navigate("/verify-email", { replace: true });
  }, [state, location.pathname, location.search, navigate]);

  if (state === "checking") return <Loading minHeight="60vh" />;
  if (state === "unverified" || state === "expired") {
    return (
      <VerifyEmailScreen
        expired={state === "expired"}
        onExpired={() => setState("expired")}
        onVerified={(dest) => {
          setState("ok");
          navigate(dest || "/setup", { replace: true });
        }}
      />
    );
  }
  return children;
};

// Fallback for already-verified visitors landing directly on /verify-email.
export const VerifyEmailRedirect = () => {
  const dest = sessionStorage.getItem(AFTER_VERIFY_KEY) || "/";
  sessionStorage.removeItem(AFTER_VERIFY_KEY);
  return <Navigate to={dest} replace />;
};

export default EmailVerificationGate;
