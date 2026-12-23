import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Moment from "react-moment";
import { get, ref, update } from "firebase/database";
import { db } from "../firebase";
import { fetchProfile, isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import { getMyInviteCode, inviteUrl } from "../api/invites";
import UserAvatar from "./UserAvatar";
import GlobalQrCode from "./GlobalQrCode";
import { SettingsSection } from "./settings/SettingsUI";

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
};

// Settings tab: the member's invite link and the people who joined with it.
const ReferralSettings = () => {
  const user = isLoggedIn();
  const { t } = useI18n();
  const [code, setCode] = useState(null);
  const [referred, setReferred] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  // Who invited me (set once, then locked) and the pending confirmation.
  const [inviter, setInviter] = useState(null);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState("");
  const [pending, setPending] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!user || !user.userId) {
        setLoading(false);
        return;
      }

      const myCode = await getMyInviteCode(user.userId).catch(() => null);
      if (!cancelled) setCode(myCode);

      try {
        const snap = await get(
          ref(db, `postit/inviteCodes/referred/${user.userId}`)
        );
        const entries = [];
        if (snap.exists()) {
          snap.forEach((child) => {
            entries.push({ uid: child.key, ...(child.val() || {}) });
          });
        }
        const withProfiles = await Promise.all(
          entries.map(async (entry) => ({
            ...entry,
            profile: await fetchProfile(entry.uid).catch(() => null),
          }))
        );
        withProfiles.sort((a, b) => (b.at || 0) - (a.at || 0));
        if (!cancelled) setReferred(withProfiles);
      } catch (e) {
        if (!cancelled) setError(t("referral.loadError"));
      }

      // The referral code I already used (if any) is final.
      const attrSnap = await get(
        ref(db, `postit/inviteCodes/attributions/${user.userId}`)
      ).catch(() => null);
      if (attrSnap && attrSnap.exists()) {
        const attr = attrSnap.val() || {};
        const inviterProfile = attr.inviterUid
          ? await fetchProfile(attr.inviterUid).catch(() => null)
          : null;
        if (!cancelled) {
          setInviter({
            uid: attr.inviterUid || null,
            code: attr.code || null,
            pseudo:
              (inviterProfile && inviterProfile.pseudo) ||
              attr.inviterUid ||
              null,
          });
        }
      }
      if (!cancelled) setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [user && user.userId]);

  const link = code ? inviteUrl(code) : "";

  const handleCopy = async () => {
    if (!link) return;
    const ok = await copyText(link);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleCheckCode = async () => {
    const code = codeInput
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 16);
    if (!code) return;
    setCodeError("");
    try {
      const snap = await get(ref(db, `postit/inviteCodes/codes/${code}`));
      if (!snap.exists()) {
        setCodeError(t("referral.codeNotFound"));
        return;
      }
      const uid = snap.val();
      if (uid === user.userId) {
        setCodeError(t("referral.ownCode"));
        return;
      }
      const profile = await fetchProfile(uid).catch(() => null);
      setPending({
        code,
        uid,
        pseudo: (profile && profile.pseudo) || uid,
      });
    } catch (e) {
      setCodeError(t("referral.checkError"));
    }
  };

  const handleConfirmCode = async () => {
    if (!pending || !user || submitting) return;
    setSubmitting(true);
    const at = Date.now();
    try {
      // One atomic write: the attribution record and the inviter's list.
      await update(ref(db), {
        [`/postit/inviteCodes/attributions/${user.userId}`]: {
          code: pending.code,
          inviterUid: pending.uid,
          at,
        },
        [`/postit/inviteCodes/referred/${pending.uid}/${user.userId}`]: {
          code: pending.code,
          at,
        },
      });
      setInviter({
        uid: pending.uid,
        code: pending.code,
        pseudo: pending.pseudo,
      });
      setPending(null);
      setCodeInput("");
      setCodeError("");
    } catch (e) {
      setPending(null);
      setCodeError(t("referral.applyError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Stack spacing={0}>
      <SettingsSection
        title={t("nav.inviteFriends")}
        description={t("referral.inviteDesc")}
      >
        <TextField
          fullWidth
          size="small"
          value={link}
          placeholder={
            loading ? t("referral.loadingLink") : t("referral.yourInviteLink")
          }
          InputProps={{ readOnly: true }}
          onFocus={(e) => e.target.select()}
        />
        <Stack
          direction="row"
          spacing={1}
          flexWrap="wrap"
          
          alignItems="center"
          sx={{ mt: 1.25 }}
        >
          <Button
            size="small"
            variant="contained"
            onClick={handleCopy}
            disabled={!link}
          >
            {copied ? t("referral.copied") : t("referral.copyLink")}
          </Button>
          {code && (
            <Typography variant="caption" color="text.secondary">
              {t("referral.yourCode")} <b>{code}</b>
            </Typography>
          )}
        </Stack>
        {link && (
          <Box sx={{ mt: 1.5, display: "flex", justifyContent: "center" }}>
            <GlobalQrCode value={link} size={180} alt={t("referral.qrAlt")} />
          </Box>
        )}
      </SettingsSection>

      <SettingsSection
        title={t("referral.referralCode")}
        description={inviter ? undefined : t("referral.codeHelp")}
      >
        {inviter ? (
          <Alert severity="success" sx={{ mt: 1 }}>
            {t("referral.joinedWith", {
              name:
                (inviter.pseudo
                  ? "@" + inviter.pseudo
                  : t("referral.aMember")) +
                (inviter.code ? " (" + inviter.code + ")" : ""),
            })}
          </Alert>
        ) : (
          <>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField
                fullWidth
                size="small"
                label={t("referral.friendCode")}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                inputProps={{ maxLength: 16 }}
              />
              <Button
                variant="outlined"
                onClick={handleCheckCode}
                disabled={!codeInput.trim()}
                sx={{ flexShrink: 0 }}
              >
                {t("referral.checkCode")}
              </Button>
            </Stack>
            {codeError && (
              <Alert severity="error" sx={{ mt: 1 }}>
                {codeError}
              </Alert>
            )}
          </>
        )}
      </SettingsSection>

      <SettingsSection
        title={t("referral.invited")}
        action={
          <Typography variant="body2" color="text.secondary">
            {referred.length}
          </Typography>
        }
        last
      >
        {error && <Alert severity="error">{error}</Alert>}

        {loading ? (
          <Typography variant="body2" color="text.secondary">
            {t("referral.loading")}
          </Typography>
        ) : referred.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t("referral.noReferrals")}
          </Typography>
        ) : (
          <List sx={{ py: 0 }}>
            {referred.map((entry, index) => {
              const pseudo =
                (entry.profile && entry.profile.pseudo) || entry.uid;
              return (
                <React.Fragment key={entry.uid}>
                  <ListItem
                    component={Link}
                    to={"/@" + pseudo}
                    sx={{ px: 0, borderRadius: 2 }}
                  >
                    <ListItemAvatar>
                      <UserAvatar
                        username={pseudo}
                        width={36}
                        height={36}
                      />
                    </ListItemAvatar>
                    <ListItemText
                      primary={"@" + pseudo}
                      secondary={entry.at ? <Moment fromNow>{entry.at}</Moment> : ""}
                    />
                  </ListItem>
                  {index < referred.length - 1 && <Divider />}
                </React.Fragment>
              );
            })}
          </List>
        )}
      </SettingsSection>

      <Dialog
        open={Boolean(pending)}
        onClose={() => !submitting && setPending(null)}
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          {t("referral.confirmTitle")}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {t("referral.codeLabel")} <b>{pending && pending.code}</b>
          </Typography>
          <Typography variant="body2">
            {t("referral.invitedBy")} <b>@{pending && pending.pseudo}</b>
          </Typography>
          <Alert severity="info" sx={{ mt: 1.5 }}>
            {t("referral.confirmInfo")}
          </Alert>
        </DialogContent>
        <DialogActions sx={{ px: 2, py: 1.5 }}>
          <Button onClick={() => setPending(null)} disabled={submitting}>
            {t("referral.cancel")}
          </Button>
          <Button
            variant="contained"
            onClick={handleConfirmCode}
            disabled={submitting}
          >
            {t("referral.confirmUse")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};

export default ReferralSettings;
