import React, { useEffect, useState } from "react";
import { Tooltip, Typography } from "@mui/material";
import { Box } from "@mui/system";
import { SealCheck as Verified } from "@phosphor-icons/react";
import { ref, get, set, remove } from "firebase/database";
import { db } from "../firebase";
import {
  pseudoToKey,
  OFFICIAL_UID,
  isOfficialUsername,
  isCertifiedUid,
  isCertifiedUsername,
} from "../helpers/authHelper";
import UserAvatar from "./UserAvatar";
import { useI18n } from "../helpers/i18n";

// Exactly three badge kinds:
//  - verified (blue seal)
//  - business (gold seal, on request)
//  - business link (the business account's avatar)
const PERMANENT = "Permanent";

let certCache = null;
let certPromise = null;

const loadCertifications = () => {
  if (certCache) return Promise.resolve(certCache);
  if (!certPromise) {
    certPromise = get(ref(db, "certifications"))
      .then((snap) => {
        const map = {};
        if (snap.exists()) {
          snap.forEach((child) => {
            map[child.key] = child.val();
          });
        }
        certCache = map;
        return map;
      })
      .catch(() => {
        certCache = {};
        return certCache;
      });
  }
  return certPromise;
};

export const refreshCertifications = () => {
  certCache = null;
  certPromise = null;
};

export const getTierForUid = async (uid) => {
  if (!uid) return null;
  if (uid === OFFICIAL_UID) return "business";
  if (isCertifiedUid(uid)) return "verified";
  const map = await loadCertifications();
  return certTier(map[uid]);
};

export const certTier = (value) => {
  if (!value) return null;
  if (value === true) return "plus";
  if (typeof value === "object" && value.tier) {
    // Stored "verified"/"gold" members are the gold Business accounts.
    if (value.tier === "verified" || value.tier === "gold") return "business";
    if (value.tier === "certified") return "verified";
    return value.tier;
  }
  return null;
};

export const CERT_COLORS = {
  plus: "#1976d2",
  verified: "#1976d2",
  business: "#f5c518",
};

export const CERT_LABELS = {
  plus: "Global Plus",
  verified: "Verified",
  business: "Business",
};

export const CERT_DESCRIPTIONS = {
  plus: "Global Plus member. The blue badge confirms an active Plus subscription.",
  verified: "This account is verified.",
  business:
    "Business account. The gold badge is granted on request to organizations and public figures.",
};

const formatSince = (ts) => {
  if (!ts) return null;
  try {
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return null;
  }
};

// Shared look for every badge hover: paper card, thin border, squircle
// radius, site font, small icons and consistent spacing.
export const BADGE_TOOLTIP_SX = {
  bgcolor: "background.paper",
  color: "text.primary",
  border: "1px solid",
  borderColor: "divider",
  borderRadius: "12px",
  cornerShape: "squircle",
  boxShadow: "0 10px 30px rgba(0, 0, 0, 0.18)",
  p: 1,
  maxWidth: 260,
  fontSize: 13,
  fontFamily: "inherit",
};

const TooltipRow = ({ icon, title, description, since }) => {
  const { t } = useI18n();
  return (
  <Box sx={{ display: "flex", alignItems: "stretch", gap: 1, minWidth: 0 }}>
    {/* Icon on the left, stretched to the full height of the hover card,
        without any box, border or background. */}
    <Box
      sx={{
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "stretch",
        minWidth: 30,
        color: "text.primary",
        "& svg": { display: "block" },
      }}
    >
      {icon}
    </Box>
    <Box sx={{ minWidth: 0, width: "100%" }}>
      {/* Badge name on the left, "since" date on the right: compact hover. */}
      <Box
        sx={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 1,
          minWidth: 0,
        }}
      >
        <Typography
          noWrap
          sx={{ fontWeight: 800, fontSize: 13.5, lineHeight: 1.25, minWidth: 0 }}
        >
          {title}
        </Typography>
        {since && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ flexShrink: 0, opacity: 0.85, whiteSpace: "nowrap" }}
          >
            {since === PERMANENT
              ? t("badge.permanent")
              : t("badge.since", { date: since })}
          </Typography>
        )}
      </Box>
      {description && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", mt: 0.25, lineHeight: 1.35 }}
        >
          {description}
        </Typography>
      )}
    </Box>
  </Box>
  );
};

// Business affiliation: a member "works at" a business account.
// Stored at postit/business/{memberUid}: { orgUid, orgUsername, reason, since, status }
const affiliationCache = {};
const affiliationPromises = {};

export const refreshBusinessAffiliation = (uid) => {
  delete affiliationCache[uid];
  delete affiliationPromises[uid];
};

export const getBusinessAffiliation = async (uid) => {
  if (!uid) return null;
  if (uid in affiliationCache) return affiliationCache[uid];
  if (!(uid in affiliationPromises)) {
    affiliationPromises[uid] = get(ref(db, `postit/business/${uid}`))
      .then((snap) => {
        const value =
          snap.exists() && snap.val().status === "active" ? snap.val() : null;
        affiliationCache[uid] = value;
        return value;
      })
      .catch(() => {
        affiliationCache[uid] = null;
        return null;
      });
  }
  return affiliationPromises[uid];
};

export const inviteToBusiness = async (owner, targetUsername, reason) => {
  try {
    if (!owner || !targetUsername) return { error: "Invalid business invite" };
    const normalized = String(targetUsername).replace(/^@/, "");
    const idSnap = await get(ref(db, "wouaffIds/" + pseudoToKey(normalized)));
    if (!idSnap.exists()) return { error: "Profile not found" };
    const targetUid = idSnap.val();
    if (targetUid === owner.userId) return { error: "You cannot invite yourself" };
    await set(ref(db, `postit/businessInvites/${targetUid}/${owner.userId}`), {
      ownerUid: owner.userId,
      ownerUsername: owner.username,
      targetUid,
      targetUsername: normalized,
      reason: String(reason || "").trim().slice(0, 240),
      status: "pending",
      createdAt: Date.now(),
    });
    return { success: true, targetUid };
  } catch (err) {
    return { error: err.message || "Invitation failed" };
  }
};

export const acceptBusinessInvite = async (ownerUid, member) => {
  try {
    if (!ownerUid || !member) return { error: "Invalid invite" };
    const inviteSnap = await get(
      ref(db, `postit/businessInvites/${member.userId}/${ownerUid}`)
    );
    if (!inviteSnap.exists() || inviteSnap.val().status !== "pending") {
      return { error: "Invitation not found or already handled" };
    }
    const invite = inviteSnap.val();
    const reason = invite.reason || "Works at this business";
    const since = Date.now();
    await set(ref(db, `postit/business/${member.userId}`), {
      orgUid: ownerUid,
      orgUsername: invite.ownerUsername,
      reason,
      since,
      status: "active",
    });
    await set(ref(db, `postit/businessMembers/${ownerUid}/${member.userId}`), {
      since,
      reason,
    });
    await set(
      ref(db, `postit/businessInvites/${member.userId}/${ownerUid}/status`),
      "accepted"
    );
    refreshBusinessAffiliation(member.userId);
    return { success: true };
  } catch (err) {
    return { error: err.message || "Could not join the business" };
  }
};

// Accepts a built-in invitation (e.g. from @global) that has no stored
// invite record: writes the affiliation directly.
export const joinBusinessDirect = async (
  ownerUid,
  ownerUsername,
  member,
  reason
) => {
  try {
    if (!ownerUid || !member) return { error: "Invalid business" };
    const since = Date.now();
    const finalReason = reason || "Works at this business";
    await set(ref(db, `postit/business/${member.userId}`), {
      orgUid: ownerUid,
      orgUsername: ownerUsername,
      reason: finalReason,
      since,
      status: "active",
    });
    await set(ref(db, `postit/businessMembers/${ownerUid}/${member.userId}`), {
      since,
      reason: finalReason,
    });
    refreshBusinessAffiliation(member.userId);
    return { success: true };
  } catch (err) {
    return { error: err.message || "Could not join the business" };
  }
};

export const declineBusinessInvite = async (ownerUid, member) => {
  try {
    if (!ownerUid || !member) return { error: "Invalid invite" };
    await set(
      ref(db, `postit/businessInvites/${member.userId}/${ownerUid}/status`),
      "declined"
    );
    return { success: true };
  } catch (err) {
    return { error: err.message || "Could not decline the invitation" };
  }
};

export const leaveBusiness = async (member) => {
  try {
    if (!member) return { error: "Invalid account" };
    const snap = await get(ref(db, `postit/business/${member.userId}`));
    const orgUid = snap.exists() ? snap.val().orgUid : null;
    await remove(ref(db, `postit/business/${member.userId}`));
    if (orgUid) {
      await remove(ref(db, `postit/businessMembers/${orgUid}/${member.userId}`));
    }
    refreshBusinessAffiliation(member.userId);
    return { success: true };
  } catch (err) {
    return { error: err.message || "Could not leave the business" };
  }
};

// Max two badges: the account badge (verified / business / plus) and the
// business-affiliation avatar. `affiliation` can be passed by the caller;
// otherwise it is loaded for the given uid.
const CertifiedBadge = ({
  uid,
  username,
  tier: forcedTier,
  official: forcedOfficial,
  size = "1em",
  affiliation = null,
  avatarOnly = false,
}) => {
  const { t } = useI18n();
  const [tier, setTier] = useState(null);
  const [loadedAffiliation, setLoadedAffiliation] = useState(null);
  const [since, setSince] = useState(null);
  const [sealOpen, setSealOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const staticMode = !!(forcedTier || forcedOfficial);

  const isGlobalAccount =
    uid === OFFICIAL_UID || (!uid && isOfficialUsername(username));
  const isCertifiedAccount =
    isCertifiedUid(uid) || (!uid && isCertifiedUsername(username));
  const permanent = isGlobalAccount || isCertifiedAccount;

  useEffect(() => {
    if (staticMode || affiliation) return undefined;
    let cancelled = false;
    getBusinessAffiliation(uid).then((value) => {
      if (!cancelled) setLoadedAffiliation(value);
    });
    return () => {
      cancelled = true;
    };
  }, [uid, affiliation, staticMode]);

  useEffect(() => {
    if (staticMode) return undefined;
    let cancelled = false;

    if (isCertifiedAccount) {
      setTier("verified");
      return undefined;
    }

    if (isGlobalAccount) {
      setTier("business");
      return () => {
        cancelled = true;
      };
    }

    loadCertifications().then(async (map) => {
      let targetUid = uid;
      if (!targetUid && username) {
        try {
          const idSnap = await get(ref(db, "wouaffIds/" + pseudoToKey(username)));
          targetUid = idSnap.exists() ? idSnap.val() : null;
        } catch (err) {
          targetUid = null;
        }
      }
      if (cancelled) return;
      setTier(certTier(map[targetUid]));
    });

    return () => {
      cancelled = true;
    };
  }, [uid, username, staticMode, isCertifiedAccount, isGlobalAccount]);

  const effTier =
    forcedTier === "gold"
      ? "business"
      : forcedTier || tier || (forcedOfficial ? "business" : null);
  const activeAffiliation = affiliation || loadedAffiliation;
  // A member of a business only gets the business avatar badge, never the
  // gold badge. Lifetime-certified accounts keep their seal.
  const isBusinessMember =
    !!activeAffiliation &&
    !!activeAffiliation.orgUid &&
    activeAffiliation.orgUid !== uid;
  const showSeal =
    !avatarOnly && !!effTier && !(isBusinessMember && effTier === "business");
  // The business link badge only marks a member linked to a business:
  // a business account itself keeps only its gold badge.
  const showLink = !avatarOnly && !!activeAffiliation;

  // "Since" is loaded lazily, only when a hover opens.
  useEffect(() => {
    if (!sealOpen && !linkOpen) return undefined;
    if (linkOpen && activeAffiliation?.since) {
      setSince(formatSince(activeAffiliation.since));
      return undefined;
    }
    if (permanent) {
      setSince(PERMANENT);
      return undefined;
    }
    if (!uid) return undefined;
    let cancelled = false;
    Promise.all([
      get(ref(db, `certifications/${uid}/since`)).catch(() => null),
      get(ref(db, `profils/${uid}/createdAt`)).catch(() => null),
    ]).then(([certSnap, profileSnap]) => {
      if (cancelled) return;
      const value =
        certSnap && certSnap.exists()
          ? certSnap.val()
          : profileSnap && profileSnap.exists()
          ? profileSnap.val()
          : null;
      setSince(formatSince(value));
    });
    return () => {
      cancelled = true;
    };
  }, [sealOpen, linkOpen, uid, permanent, activeAffiliation?.since]);

  if (!showSeal && !showLink) return null;

  const color = CERT_COLORS[effTier] || CERT_COLORS.verified;
  const label = t(`badge.label.${effTier || "verified"}`);
  const description = t(`badge.desc.${effTier || "verified"}`);

  const sealTooltip = (
    <TooltipRow
      icon={<Verified size={28} color={color} weight="fill" />}
      title={label}
      description={description}
      since={since}
    />
  );

  const linkTooltip = (
    <TooltipRow
      icon={
        <UserAvatar
          username={activeAffiliation?.orgUsername || username}
          width={40}
          height={40}
          fit="contain"
          component="span"
        />
      }
      title={t("badge.business")}
      description={
        activeAffiliation?.orgUsername
          ? t("badge.linkDesc", { username: activeAffiliation.orgUsername })
          : t("badge.businessAccount")
      }
      since={since}
    />
  );

  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.25,
        ml: "0.2em",
        verticalAlign: "middle",
        lineHeight: 1,
        flexShrink: 0,
      }}
    >
      {showSeal && (
        <Tooltip
          title={sealTooltip}
          placement="top"
          onOpen={() => setSealOpen(true)}
          componentsProps={{ tooltip: { sx: BADGE_TOOLTIP_SX } }}
        >
          <Box
            component="span"
            tabIndex={0}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              lineHeight: 0,
              cursor: "default",
            }}
          >
            <Verified
              size={size}
              color={color}
              weight="fill"
              style={{ display: "block" }}
            />
          </Box>
        </Tooltip>
      )}
      {showLink && (
        <Tooltip
          title={linkTooltip}
          placement="top"
          onOpen={() => setLinkOpen(true)}
          componentsProps={{ tooltip: { sx: BADGE_TOOLTIP_SX } }}
        >
          <Box
            component="span"
            tabIndex={0}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: size,
              height: size,
              borderRadius: "4px",
              cornerShape: "squircle",
              overflow: "hidden",
              flexShrink: 0,
            }}
          >
            <UserAvatar
              width={size}
              height={size}
              username={activeAffiliation?.orgUsername || username}
              fit="contain"
              component="span"
              transparent
            />
          </Box>
        </Tooltip>
      )}
    </Box>
  );
};

export default CertifiedBadge;
