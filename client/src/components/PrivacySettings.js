import {
  Alert,
  Box,
  CircularProgress,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { fetchProfile, isLoggedIn } from "../helpers/authHelper";
import { updatePrivacy } from "../api/users";
import { MESSAGE_POLICIES, normalizePrivacy } from "../helpers/privacy";
import { useI18n } from "../helpers/i18n";
import { invalidateAvatarCache } from "./UserAvatar";
import { SettingRow, SettingsSection } from "./settings/SettingsUI";

// Privacy & visibility settings, saved to /profils/{uid}/privacy.
const PrivacySettings = () => {
  const user = isLoggedIn();
  const { t } = useI18n();
  const userId = user && (user.userId || user._id);
  const [privacy, setPrivacy] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!userId) return;
    fetchProfile(userId).then((profile) => {
      if (!cancelled) {
        setPrivacy(normalizePrivacy(profile && profile.privacy));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // The "saved" confirmation fades away on its own.
  useEffect(() => {
    if (!feedback || feedback.severity !== "success") return;
    const timer = setTimeout(() => setFeedback(null), 2500);
    return () => clearTimeout(timer);
  }, [feedback]);

  const apply = async (patch) => {
    if (!privacy || saving || !user) return;
    const previous = privacy;
    const next = { ...privacy, ...patch };

    setPrivacy(next);
    setSaving(true);
    setFeedback(null);

    const data = await updatePrivacy(user, next);
    setSaving(false);

    if (data.error) {
      setPrivacy(previous);
      setFeedback({ severity: "error", text: data.error });
      return;
    }

    invalidateAvatarCache();
    setFeedback({ severity: "success", text: t("privacy.saved") });
  };

  if (!user) {
    return <Alert severity="warning">{t("privacy.signIn")}</Alert>;
  }

  if (!privacy) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
        <CircularProgress size={24} />
      </Box>
    );
  }

  return (
    <Stack spacing={0}>
      {feedback && (
        <Alert
          severity={feedback.severity}
          onClose={() => setFeedback(null)}
          sx={{ mb: 1.5 }}
        >
          {feedback.text}
        </Alert>
      )}

      <SettingsSection title={t("privacy.controls")}>
        <SettingRow
          title={t("privacy.privateProfile")}
          description={t("privacy.privateProfileDesc")}
          control={
            <Switch
              checked={privacy.privateProfile}
              onChange={(e) => apply({ privateProfile: e.target.checked })}
              disabled={saving}
              inputProps={{ "aria-label": t("privacy.privateProfile") }}
            />
          }
        />

        <SettingRow
          title={t("privacy.directMessages")}
          description={t("privacy.directMessagesDesc")}
          control={
            <TextField
              select
              size="small"
              value={privacy.messages}
              onChange={(e) => apply({ messages: e.target.value })}
              disabled={saving}
              sx={{ minWidth: { xs: 140, sm: 160 } }}
              inputProps={{ "aria-label": t("privacy.whoCanMessage") }}
            >
              {MESSAGE_POLICIES.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
          }
        />

        <SettingRow
          last
          title={t("privacy.activityStatus")}
          description={t("privacy.activityStatusDesc")}
          control={
            <Switch
              checked={privacy.showActivity}
              onChange={(e) => apply({ showActivity: e.target.checked })}
              disabled={saving}
              inputProps={{ "aria-label": t("privacy.showActivity") }}
            />
          }
        />
      </SettingsSection>

      <SettingsSection last title={t("privacy.howItWorks")}>
        <Typography variant="body2" color="text.secondary">
          {t("privacy.howItWorksDesc")}
        </Typography>
      </SettingsSection>
    </Stack>
  );
};

export default PrivacySettings;
