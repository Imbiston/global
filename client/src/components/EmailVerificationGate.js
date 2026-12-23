import { Alert, Button, Card, Container, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { onAuthStateChanged, sendEmailVerification, signOut } from "firebase/auth";
import { auth } from "../firebase";
import { useI18n } from "../helpers/i18n";
import Loading from "./Loading";
import Logo from "./Logo";

// Waiting screen shown after signup (and to any signed-in account whose
// email is not verified yet). It polls Firebase so the app unlocks by
// itself once the link is clicked, then forces a fresh ID token so the
// database rules see email_verified = true.
export const VerifyEmailScreen = ({ onVerified }) => {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState("info");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    const user = auth.currentUser;
    setEmail((user && user.email) || "");
  }, []);

  useEffect(() => {
    if (!cooldown) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        await user.reload();
      } catch (e) {
        return;
      }
      if (!cancelled && user.emailVerified) {
        // Refresh the token: rules check auth.token.email_verified.
        await user.getIdToken(true).catch(() => {});
        if (!cancelled) onVerified();
      }
    };
    check();
    const interval = setInterval(check, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [onVerified]);

  const resend = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setMessage("");
    try {
      await sendEmailVerification(auth.currentUser, {
        url: window.location.origin + "/",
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
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } finally {
      localStorage.removeItem("user");
    }
  };

  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <Card sx={{ p: 3 }}>
        <Stack spacing={2} alignItems="center" textAlign="center">
          <Logo height={64} />
          <Typography variant="h5" sx={{ fontWeight: 800 }}>
            {t("emailGate.title")}
          </Typography>
          <Typography color="text.secondary">
            {t("emailGate.sentTo")} <b>{email || t("emailGate.yourAddress")}</b>.{" "}
            {t("emailGate.unlockHint")}
          </Typography>
          {message && (
            <Alert severity={severity} sx={{ width: "100%", textAlign: "left" }}>
              {message}
            </Alert>
          )}
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1}
            sx={{ width: "100%" }}
          >
            <Button
              fullWidth
              variant="outlined"
              onClick={resend}
              disabled={busy || cooldown > 0}
            >
              {cooldown > 0
                ? t("emailGate.resendIn", { seconds: cooldown })
                : t("emailGate.resend")}
            </Button>
          </Stack>
          <Button size="small" color="inherit" onClick={logout} disabled={busy}>
            {t("emailGate.useAnotherAccount")}
          </Button>
        </Stack>
      </Card>
    </Container>
  );
};

// Blocks every route while the signed-in account has an unverified email.
const EmailVerificationGate = ({ children }) => {
  const [state, setState] = useState("checking");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setState(!user || user.emailVerified ? "ok" : "unverified");
    });
    return unsubscribe;
  }, []);

  if (state === "checking") return <Loading minHeight="60vh" />;
  if (state === "unverified") {
    return <VerifyEmailScreen onVerified={() => setState("ok")} />;
  }
  return children;
};

export default EmailVerificationGate;
