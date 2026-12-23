import {
  Alert,
  Button,
  Card,
  CircularProgress,
  Stack,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import Moment from "react-moment";
import { clearSecurityLog, getSecurityLog, pruneSecurityLog } from "../api/securityLog";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import { SettingsSection } from "./settings/SettingsUI";

const TYPE_LABELS = {
  login: { en: "Login", fr: "Connexion" },
  logout: { en: "Logout", fr: "D?connexion" },
  password_reset: { en: "Password reset", fr: "R?initialisation du mot de passe" },
  email_change: { en: "Email change", fr: "Changement d'email" },
  settings_change: { en: "Settings change", fr: "Changement de param?tres" },
};

const labelFor = (type, lang) => {
  const entry = TYPE_LABELS[type];
  if (entry) return entry[lang] || entry.en;
  return type || "-";
};

const SecurityLogSettings = () => {
  const user = isLoggedIn();
  const uid = user && (user.userId || user._id);
  const { t, lang } = useI18n();
  const tr = (key, fr, en) => { const v = t(key); return v === key ? (lang === 'fr' ? fr : en) : v; };
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    if (!uid) { setLoading(false); return; }
    setLoading(true);
    await pruneSecurityLog(uid);
    const data = await getSecurityLog(uid, 50);
    setRows(data);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [uid]);

  const handleClear = async () => {
    if (!uid || busy) return;
    if (!window.confirm(tr("settings.securityLogClearConfirm", "Effacer tout l'historique de s?curit? ?", "Clear all security history?"))) return;
    setBusy(true);
    setError("");
    const res = await clearSecurityLog(uid);
    setBusy(false);
    if (res.error) setError(res.error);
    else setRows([]);
  };

  if (!uid) return <Alert severity="warning">{tr("privacy.signIn","Connecte-toi pour voir ceci.","Sign in to view this.")}</Alert>;

  return (
    <Stack spacing={0}>
      <SettingsSection
        title={tr("settings.securityLogTitle","Historique de s?curit?","Security history")}
        description={tr("settings.securityLogDesc","Connexions et actions de s?curit? r?centes sur ton compte (conserv?es 90 jours).","Recent sign-ins and security actions on your account (kept for 90 days).")}
      >
        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          <Button size="small" variant="outlined" onClick={load} disabled={loading}>
            {tr("settings.securityLogRefresh","Actualiser","Refresh")}
          </Button>
          <Button size="small" color="error" variant="outlined" onClick={handleClear} disabled={busy || rows.length === 0}>
            {tr("settings.securityLogClear","Tout effacer","Clear all")}
          </Button>
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {loading ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <CircularProgress size={16} />
            <Typography variant="body2" color="text.secondary">{tr("mod.loading","Chargement?","Loading?")}</Typography>
          </Stack>
        ) : rows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">{tr("settings.securityLogEmpty","Aucun ?v?nement pour le moment.","No events yet.")}</Typography>
        ) : (
          <Stack spacing={1}>
            {rows.map((row) => (
              <Card key={row.id} variant="outlined" sx={{ p: 1.25 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1} flexWrap="wrap">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {labelFor(row.type, lang)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    <Moment fromNow>{row.at}</Moment>
                  </Typography>
                </Stack>
                {row.ua && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5, wordBreak: "break-word" }}>
                    {row.ua}
                  </Typography>
                )}
              </Card>
            ))}
          </Stack>
        )}
      </SettingsSection>
      <SettingsSection
        title={tr("settings.securityLogSessionsTitle","Sessions","Sessions")}
        description={tr("settings.securityLogSessionsDesc","Gestion des sessions","Session management")}
      >
        <Typography variant="body2" color="text.secondary">
          {tr("settings.securityLogSessionsNote","Firebase ne permet pas de lister ou r?voquer les sessions distantes c?t? client. Cet historique affiche les connexions r?centes ; pour s?curiser ton compte, change ton mot de passe puis d?connecte-toi.","Firebase does not allow listing or revoking remote sessions from the client. This history shows recent sign-ins; to secure your account, change your password then sign out.")}
        </Typography>
      </SettingsSection>
    </Stack>
  );
};

export default SecurityLogSettings;
