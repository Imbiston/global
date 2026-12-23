import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { getRecommendedUsers } from "../api/users";
import { fetchProfile, isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import FollowButton from "./FollowButton";
import UserAvatar from "./UserAvatar";

const ONBOARDED_KEY = "Global:onboarded";
const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000;

// First-run dialog: suggests a few profiles to follow so the feed is not
// empty. Only shown to recent accounts, once per browser.
const OnboardingDialog = () => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const user = isLoggedIn();

  useEffect(() => {
    let cancelled = false;
    if (!user || !user.userId) return undefined;
    try {
      if (localStorage.getItem(ONBOARDED_KEY)) return undefined;
    } catch (e) {
      return undefined;
    }

    const load = async () => {
      const profile = await fetchProfile(user.userId).catch(() => null);
      const createdAt = profile ? Number(profile.createdAt || 0) : 0;
      // Never bother established members with a first-run dialog.
      if (!createdAt || Date.now() - createdAt > NEW_ACCOUNT_MS) return;

      const list = await getRecommendedUsers().catch(() => []);
      if (cancelled) return;
      setSuggestions((list || []).slice(0, 3));
      setOpen(true);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [user && user.userId]);

  const close = () => {
    try {
      localStorage.setItem(ONBOARDED_KEY, "1");
    } catch (e) {
      // Storage unavailable: the dialog may show again next time.
    }
    setOpen(false);
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 800 }}>
        {t("onboarding.title")}
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t("onboarding.subtitle")}
        </Typography>
        <Stack spacing={1.5}>
          {suggestions.map((person) => {
            const uid = person._id || person.userId;
            return (
              <Stack
                key={uid}
                direction="row"
                spacing={1.5}
                alignItems="center"
              >
                <UserAvatar
                  username={person.username}
                  width={40}
                  height={40}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                    @{person.username}
                  </Typography>
                </Box>
                <FollowButton targetUid={uid} size="small" />
              </Stack>
            );
          })}
          {suggestions.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              {t("onboarding.noSuggestions")}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.5 }}>
        <Button onClick={close}>{t("onboarding.continue")}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default OnboardingDialog;
