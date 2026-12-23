import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { fetchProfile, isLoggedIn } from "../helpers/authHelper";
import {
  getBlockedUids,
  getMutedUids,
  unblockUser,
  unmuteUser,
} from "../helpers/blocks";
import UserAvatar from "./UserAvatar";
import { useI18n } from "../helpers/i18n";
import { SettingsSection } from "./settings/SettingsUI";

// Blocked and muted accounts, moved out of the privacy page so each setting
// lives in its own place. Same data, same actions as before.
const BlockedAccountsSettings = () => {
  const user = isLoggedIn();
  const { t } = useI18n();
  const userId = user && (user.userId || user._id);
  const [blockedAccounts, setBlockedAccounts] = useState(null);
  const [mutedAccounts, setMutedAccounts] = useState(null);

  const loadAccountLists = async () => {
    if (!userId) return;
    const [blocked, muted] = await Promise.all([
      getBlockedUids(),
      getMutedUids(),
    ]);
    const resolve = async (uids) =>
      Promise.all(
        [...uids].map(async (uid) => ({
          uid,
          profile: await fetchProfile(uid).catch(() => null),
        }))
      );
    const [blockedList, mutedList] = await Promise.all([
      resolve(blocked),
      resolve(muted),
    ]);
    setBlockedAccounts(blockedList);
    setMutedAccounts(mutedList);
  };

  useEffect(() => {
    loadAccountLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  if (!user) {
    return <Alert severity="warning">{t("privacy.signIn")}</Alert>;
  }

  const loading = blockedAccounts === null || mutedAccounts === null;
  const empty =
    !loading && blockedAccounts.length === 0 && mutedAccounts.length === 0;

  return (
    <SettingsSection last title={t("privacy.blockedMuted")}>
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
          <CircularProgress size={18} />
        </Box>
      ) : empty ? (
        <Typography variant="body2" color="text.secondary">
          {t("privacy.noneBlocked")}
        </Typography>
      ) : (
        <Stack divider={<Divider flexItem />}>
          {blockedAccounts.map(({ uid, profile }) => (
            <Stack
              key={"block-" + uid}
              direction="row"
              spacing={1.25}
              alignItems="center"
              sx={{ py: 1.25, minWidth: 0 }}
            >
              <UserAvatar
                username={(profile && profile.pseudo) || uid}
                width={32}
                height={32}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  @{(profile && profile.pseudo) || uid}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap>
                  {t("privacy.blocked")}
                </Typography>
              </Box>
              <Button
                size="small"
                sx={{ flexShrink: 0 }}
                onClick={async () => {
                  await unblockUser(uid);
                  loadAccountLists();
                }}
              >
                {t("privacy.unblock")}
              </Button>
            </Stack>
          ))}
          {mutedAccounts.map(({ uid, profile }) => (
            <Stack
              key={"mute-" + uid}
              direction="row"
              spacing={1.25}
              alignItems="center"
              sx={{ py: 1.25, minWidth: 0 }}
            >
              <UserAvatar
                username={(profile && profile.pseudo) || uid}
                width={32}
                height={32}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  @{(profile && profile.pseudo) || uid}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap>
                  {t("privacy.muted")}
                </Typography>
              </Box>
              <Button
                size="small"
                sx={{ flexShrink: 0 }}
                onClick={async () => {
                  await unmuteUser(uid);
                  loadAccountLists();
                }}
              >
                {t("privacy.unmute")}
              </Button>
            </Stack>
          ))}
        </Stack>
      )}
    </SettingsSection>
  );
};

export default BlockedAccountsSettings;
