import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { onValue, ref } from "firebase/database";
import { Buildings as BusinessIcon } from "@phosphor-icons/react";
import { db } from "../firebase";
import {
  OFFICIAL_UID,
  fetchProfile,
  isCertifiedUid,
} from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import {
  acceptBusinessInvite,
  declineBusinessInvite,
  getBusinessAffiliation,
  getTierForUid,
  inviteToBusiness,
  joinBusinessDirect,
  leaveBusiness,
  refreshBusinessAffiliation,
} from "./CertifiedBadge";
import { SettingsSection } from "./settings/SettingsUI";
import UserAvatar from "./UserAvatar";

const BusinessSettings = ({ user }) => {
  const { t } = useI18n();
  const [affiliation, setAffiliation] = useState(null);
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteReason, setInviteReason] = useState("");
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [incoming, setIncoming] = useState([]);
  const [members, setMembers] = useState([]);
  const [memberNames, setMemberNames] = useState({});
  const [dismissedGlobalInvite, setDismissedGlobalInvite] = useState(false);
  // Only the gold Business badge can manage a business (invite members,
  // see its members). Everyone else only sees the invitations.
  const [isBusiness, setIsBusiness] = useState(false);

  useEffect(() => {
    if (!user) {
      setIsBusiness(false);
      return undefined;
    }
    let cancelled = false;
    getTierForUid(user.userId).then((tier) => {
      if (!cancelled) setIsBusiness(tier === "business");
    });
    return () => {
      cancelled = true;
    };
  }, [user && user.userId]);

  const reloadAffiliation = () => {
    if (!user) {
      setAffiliation(null);
      return;
    }
    refreshBusinessAffiliation(user.userId);
    getBusinessAffiliation(user.userId).then(setAffiliation);
  };

  useEffect(reloadAffiliation, [user && user.userId]);

  useEffect(() => {
    if (!user) return undefined;
    const unsub = onValue(
      ref(db, `postit/businessInvites/${user.userId}`),
      (snap) => {
        const list = [];
        if (snap.exists()) {
          snap.forEach((child) => {
            const v = child.val() || {};
            if (v.status === "pending") list.push({ id: child.key, ...v });
          });
        }
        setIncoming(list);
      },
      () => setIncoming([])
    );
    return () => unsub();
  }, [user && user.userId]);

  useEffect(() => {
    if (!user) return undefined;
    const unsub = onValue(
      ref(db, `postit/businessMembers/${user.userId}`),
      (snap) => {
        const list = [];
        if (snap.exists()) {
          snap.forEach((child) => {
            list.push({ uid: child.key, ...(child.val() || {}) });
          });
        }
        setMembers(list);
      },
      () => setMembers([])
    );
    return () => unsub();
  }, [user && user.userId]);

  // Resolve the usernames of the members (stored by uid).
  useEffect(() => {
    const missing = members
      .map((m) => m.uid)
      .filter((uid) => uid && !(uid in memberNames));
    if (!missing.length) return;
    Promise.all(
      missing.map(async (uid) => [uid, await fetchProfile(uid).catch(() => null)])
    ).then((entries) => {
      setMemberNames((prev) => {
        const next = { ...prev };
        entries.forEach(([uid, profile]) => {
          next[uid] = profile && profile.pseudo ? profile.pseudo : uid;
        });
        return next;
      });
    });
  }, [members]);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!user || busy) return;
    setBusy(true);
    setStatus(null);
    const data = await inviteToBusiness(user, inviteUsername, inviteReason);
    setBusy(false);
    if (data.error) {
      setStatus({ severity: "error", text: data.error });
    } else {
      setInviteUsername("");
      setInviteReason("");
      setStatus({
        severity: "success",
        text: t("business.inviteSent", {
          username: inviteUsername.trim().replace(/^@/, ""),
        }),
      });
    }
  };

  const handleAccept = async (invite) => {
    if (!user || busy) return;
    setBusy(true);
    const data = invite.builtin
      ? await joinBusinessDirect(
          invite.ownerUid,
          invite.ownerUsername,
          user,
          invite.reason
        )
      : await acceptBusinessInvite(invite.ownerUid, user);
    setBusy(false);
    setStatus(
      data.error
        ? { severity: "error", text: data.error }
        : {
            severity: "success",
            text: t("business.joined", { username: invite.ownerUsername }),
          }
    );
    if (!data.error) reloadAffiliation();
  };

  const handleDecline = async (invite) => {
    if (!user || busy) return;
    if (invite.builtin) {
      setDismissedGlobalInvite(true);
      return;
    }
    setBusy(true);
    await declineBusinessInvite(invite.ownerUid, user);
    setBusy(false);
  };

  const handleLeave = async () => {
    if (!user || busy) return;
    setBusy(true);
    const data = await leaveBusiness(user);
    setBusy(false);
    setStatus(
      data.error
        ? { severity: "error", text: data.error }
        : { severity: "success", text: t("business.left") }
    );
    if (!data.error) reloadAffiliation();
  };

  if (!user) {
    return (
      <SettingsSection
        title={t("business.title")}
        description={t("business.signInManage")}
        last
      >
        <Typography variant="body2" color="text.secondary">
          {t("business.signInJoin")}
        </Typography>
      </SettingsSection>
    );
  }

  // Built-in invitation from @global for the certified team accounts
  // (no stored invite needed).
  const globalInvite =
    isCertifiedUid(user.userId) &&
    !affiliation &&
    !dismissedGlobalInvite &&
    !incoming.some((i) => i.ownerUid === OFFICIAL_UID)
      ? {
          id: "global-builtin",
          ownerUid: OFFICIAL_UID,
          ownerUsername: "global",
          reason: t("business.worksAtGlobal"),
          builtin: true,
        }
      : null;
  const allIncoming = globalInvite ? [globalInvite, ...incoming] : incoming;
  const hasInvitations = allIncoming.length > 0;

  return (
    <Box>
      <SettingsSection
        title={t("business.title")}
        description={t("business.joinDesc")}
        last={!hasInvitations && !isBusiness}
      >
        {affiliation ? (
          <Stack
            direction="row"
            spacing={1.5}
            rowGap={1}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
          >
            <UserAvatar
              username={affiliation.orgUsername}
              width={48}
              height={48}
            />
            <Box sx={{ minWidth: 0, flex: "1 1 160px" }}>
              <Typography sx={{ fontWeight: 700 }} noWrap>
                @{affiliation.orgUsername}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {affiliation.reason || t("business.member")}
              </Typography>
            </Box>
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{ ml: "auto" }}
            >
              <Chip
                size="small"
                label={t("business.memberChip")}
                color="success"
              />
              <Button
                size="small"
                color="error"
                onClick={handleLeave}
                disabled={busy}
              >
                {t("business.leave")}
              </Button>
            </Stack>
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {t("business.notLinked")}
          </Typography>
        )}
      </SettingsSection>

      {hasInvitations && (
        <SettingsSection
          title={t("business.invitations")}
          description={t("business.invitationsDesc")}
          last={!isBusiness}
        >
          <Stack spacing={1.25} divider={<Divider flexItem />}>
            {allIncoming.map((invite) => (
              <Stack
                key={invite.id}
                direction="row"
                spacing={1.5}
                rowGap={1}
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
              >
                <UserAvatar
                  username={invite.ownerUsername}
                  width={40}
                  height={40}
                />
                <Box sx={{ minWidth: 0, flex: "1 1 140px" }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                    @{invite.ownerUsername}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {invite.reason || t("business.invitesYou")}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={0.5} sx={{ ml: "auto" }}>
                  <Button
                    size="small"
                    onClick={() => handleAccept(invite)}
                    disabled={busy}
                  >
                    {t("business.accept")}
                  </Button>
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => handleDecline(invite)}
                    disabled={busy}
                  >
                    {t("business.decline")}
                  </Button>
                </Stack>
              </Stack>
            ))}
          </Stack>
        </SettingsSection>
      )}

      {isBusiness && (
        <>
          <SettingsSection
            title={t("business.inviteSomeone")}
            description={t("business.inviteDesc")}
          >
            <Box component="form" onSubmit={handleInvite}>
              <Stack spacing={1.25}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1.25}
                >
                  <TextField
                    fullWidth
                    size="small"
                    label={t("business.username")}
                    placeholder={t("business.usernamePlaceholder")}
                    value={inviteUsername}
                    onChange={(e) => setInviteUsername(e.target.value)}
                  />
                  <TextField
                    fullWidth
                    size="small"
                    label={t("business.reason")}
                    placeholder={t("business.reasonPlaceholder")}
                    value={inviteReason}
                    onChange={(e) => setInviteReason(e.target.value)}
                  />
                </Stack>
                <Box>
                  <Button
                    type="submit"
                    size="small"
                    variant="contained"
                    startIcon={<BusinessIcon size={18} />}
                    disabled={busy || !inviteUsername.trim()}
                  >
                    {t("business.sendInvitation")}
                  </Button>
                </Box>
              </Stack>
            </Box>
          </SettingsSection>

          <SettingsSection
            title={t("business.members")}
            description={
              members.length > 1
                ? t("business.membersDescPlural", { count: members.length })
                : t("business.membersDesc", { count: members.length })
            }
            last
          >
            {members.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                {t("business.noMembers")}
              </Typography>
            ) : (
              <Stack spacing={1} divider={<Divider flexItem />}>
                {members.map((m) => {
                  const pseudo = memberNames[m.uid] || m.uid;
                  return (
                    <Stack
                      key={m.uid}
                      direction="row"
                      spacing={1.25}
                      alignItems="center"
                    >
                      <UserAvatar username={pseudo} width={36} height={36} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography variant="body2" noWrap>
                          @{pseudo}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          noWrap
                        >
                          {m.reason || t("business.member")}
                        </Typography>
                      </Box>
                    </Stack>
                  );
                })}
              </Stack>
            )}
          </SettingsSection>
        </>
      )}

      {status && (
        <Alert severity={status.severity} sx={{ mt: 2 }}>
          {status.text}
        </Alert>
      )}
    </Box>
  );
};

export default BusinessSettings;
