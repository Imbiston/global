import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { get, push, ref, update } from "firebase/database";
import { CopySimple, Code, ShieldCheck, Sparkle } from "@phosphor-icons/react";
import { db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import UserAvatar from "./UserAvatar";
import ImageUploadButton from "./ImageUploadButton";
import { SettingsSection } from "./settings/SettingsUI";

// Developer program (beta, early access for certified accounts).
// A developer creates a project (name + avatar): that is what the consent
// page of their connection URL displays.
const DeveloperSettings = () => {
  const { t } = useI18n();
  const user = isLoggedIn();
  const uid = user && user.userId;

  const [apps, setApps] = useState(null);
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [copied, setCopied] = useState(null);

  const loadApps = async () => {
    if (!uid) return;
    try {
      const snap = await get(ref(db, "postit/devProgram/byOwner/" + uid));
      const ids = snap.exists() ? Object.keys(snap.val()) : [];
      const list = await Promise.all(
        ids.map(async (appId) => {
          const appSnap = await get(ref(db, "postit/devProgram/apps/" + appId));
          return appSnap.exists() ? { id: appId, ...appSnap.val() } : null;
        })
      );
      setApps(list.filter(Boolean));
    } catch (e) {
      setApps([]);
    }
  };

  useEffect(() => {
    loadApps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!uid || creating) return;
    const clean = name.trim();
    if (clean.length < 2) return;
    setCreating(true);
    setFeedback(null);
    try {
      const appRef = push(ref(db, "postit/devProgram/apps"));
      const now = Date.now();
      await update(ref(db), {
        ["/postit/devProgram/apps/" + appRef.key]: {
          name: clean,
          avatarUrl: avatarUrl || "",
          ownerUid: uid,
          createdAt: now,
        },
        ["/postit/devProgram/byOwner/" + uid + "/" + appRef.key]: {
          createdAt: now,
        },
      });
      setName("");
      setAvatarUrl("");
      setFeedback({ severity: "success", text: t("developer.created") });
      await loadApps();
    } catch (err) {
      setFeedback({
        severity: "error",
        text: err.message || t("developer.createError"),
      });
    }
    setCreating(false);
  };

  const authorizeUrl = (appId) => {
    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: "https://ton-app.example/callback",
      state: "aleatoire",
      code_challenge: "PKCE-S256",
      code_challenge_method: "S256",
      scope: "profile:read",
    });
    return window.location.origin + "/authorize?" + params.toString();
  };

  return (
    <Stack spacing={0}>
      <SettingsSection
        title={
          <Stack direction="row" spacing={1} alignItems="center">
            <Code size={20} color="#1976d2" />
            <span>{t("developer.title")}</span>
          </Stack>
        }
        description={t("developer.subtitle")}
      >
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
          <Chip
            size="small"
            color="primary"
            icon={<Sparkle size={14} weight="fill" />}
            label={t("developer.earlyAccess")}
          />
          <Chip size="small" label="Beta" />
          <Chip size="small" icon={<ShieldCheck size={14} />} label="OAuth 2.0 + PKCE" />
        </Stack>
      </SettingsSection>

      <SettingsSection
        title={t("developer.projectsTitle")}
        description={t("developer.projectsDesc")}
      >
        {feedback && (
          <Alert severity={feedback.severity} sx={{ mb: 1.5 }}>
            {feedback.text}
          </Alert>
        )}

        <Box component="form" onSubmit={handleCreate}>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <UserAvatar username="dev" width={48} height={48} />
              <TextField
                size="small"
                fullWidth
                label={t("developer.projectName")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                inputProps={{ maxLength: 40 }}
              />
            </Stack>
            <Stack direction="row" spacing={1} alignItems="center">
              <ImageUploadButton
                onUploaded={(url) => setAvatarUrl(url)}
              />
              <Typography variant="caption" color="text.secondary" noWrap>
                {t("developer.projectAvatar")}
                {avatarUrl ? " ✓" : ""}
              </Typography>
            </Stack>
            <Button
              type="submit"
              variant="contained"
              disabled={creating || name.trim().length < 2}
              sx={{ borderRadius: 999, alignSelf: "flex-start", textTransform: "none" }}
            >
              {t("developer.createProject")}
            </Button>
          </Stack>
        </Box>

        {apps && apps.length > 0 && (
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            {apps.map((app) => (
              <Box
                key={app.id}
                sx={{
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                  cornerShape: "squircle",
                  p: 1.5,
                }}
              >
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <UserAvatar username="dev" width={40} height={40} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography sx={{ fontWeight: 800 }} noWrap>
                      {app.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      client_id : {app.id}
                    </Typography>
                  </Box>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                  {t("developer.connectionUrl")}
                </Typography>
                <Box
                  component="code"
                  sx={{
                    display: "block",
                    mt: 0.5,
                    p: 1,
                    borderRadius: 1.5,
                    bgcolor: "action.hover",
                    fontSize: 11.5,
                    wordBreak: "break-all",
                  }}
                >
                  {authorizeUrl(app.id)}
                </Box>
                <Button
                  size="small"
                  startIcon={<CopySimple size={16} />}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(authorizeUrl(app.id));
                      setCopied(app.id);
                      setTimeout(() => setCopied(null), 1500);
                    } catch (e) {}
                  }}
                  sx={{ mt: 0.5, textTransform: "none" }}
                >
                  {copied === app.id ? t("developer.copied") : t("developer.copyUrl")}
                </Button>
              </Box>
            ))}
          </Stack>
        )}
      </SettingsSection>

      <SettingsSection
        title={t("developer.signInTitle")}
        description={t("developer.signInDesc")}
      >
        <Alert severity="info" sx={{ borderRadius: 2, cornerShape: "squircle" }}>
          {t("developer.comingSoon")}
        </Alert>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          {t("developer.securityNote")}
        </Typography>
      </SettingsSection>

      <SettingsSection
        title={t("developer.howTitle")}
        description={t("developer.howDesc")}
        last
      >
        <Stack component="ol" spacing={0.75} sx={{ pl: 2.5, m: 0, color: "text.secondary" }}>
          <li>{t("developer.howStep1")}</li>
          <li>{t("developer.howStep2")}</li>
          <li>{t("developer.howStep3")}</li>
          <li>{t("developer.howStep4")}</li>
        </Stack>
      </SettingsSection>
    </Stack>
  );
};

export default DeveloperSettings;
