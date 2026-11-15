import React, { useEffect, useState } from "react";
import { Tooltip } from "@mui/material";
import { Box } from "@mui/system";
import Verified from "@mui/icons-material/Verified";
import WorkspacePremium from "@mui/icons-material/WorkspacePremium";
import { ref, get } from "firebase/database";
import { db } from "../firebase";
import {
  pseudoToKey,
  OFFICIAL_UID,
  OFFICIAL_USERNAME,
} from "../helpers/authHelper";

// The certifications node is tiny: fetch it once and share the result.
// Values: true | {tier:"plus"} -> blue Colibri Plus badge
//         {tier:"verified"}   -> gold badge for public figures/admins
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

// Tier helpers shared with the rest of the app
export const certTier = (value) => {
  if (!value) return null;
  if (value === true) return "plus";
  if (typeof value === "object" && value.tier) return value.tier;
  return null;
};

export const CERT_COLORS = {
  plus: "#1d9bf0",
  verified: "#f5c518",
};

export const CERT_LABELS = {
  plus: "Colibri Plus member",
  verified: "Verified account — official or public figure",
};

// Verified badge shown next to a username.
// Gold for the staff-granted "verified" tier, blue for Colibri Plus.
// Pass `uid` when available (posts, comments, user lists), `username` otherwise.
// Pass `tier` ("plus"|"verified"|"gold") or `official` to render a static
// badge without any lookup — used for previews (e.g. the comparison page).
const CertifiedBadge = ({
  uid,
  username,
  tier: forcedTier,
  official: forcedOfficial,
  size = 16,
  nudge = -8,
}) => {
  const [tier, setTier] = useState(null);
  const [official, setOfficial] = useState(false);
  const staticMode = !!(forcedTier || forcedOfficial);

  useEffect(() => {
    if (staticMode) return undefined;
    let cancelled = false;

    if (username === OFFICIAL_USERNAME) {
      setOfficial(true);
      return () => {
        cancelled = true;
      };
    }

    loadCertifications().then(async (map) => {
      let targetUid = uid;
      if (!targetUid && username) {
        try {
          const idSnap = await get(
            ref(db, "wouaffIds/" + pseudoToKey(username))
          );
          targetUid = idSnap.exists() ? idSnap.val() : null;
        } catch (err) {
          targetUid = null;
        }
      }
      if (cancelled) return;
      if (targetUid === OFFICIAL_UID) {
        setOfficial(true);
      } else {
        setTier(certTier(map[targetUid]));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [uid, username, staticMode]);

  const effOfficial = forcedOfficial || official;
  const effTier =
    forcedTier === "gold" ? "verified" : forcedTier || tier;

  if (effOfficial) {
    return (
      <Tooltip title="Official Colibri account" arrow>
        <Box
          component="span"
          sx={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            height: "1em",
            width: "1em",
            ml: "0.18em",
            mr: "0.05em",
            verticalAlign: "middle",
            lineHeight: 0,
            transform: `translateY(${nudge}%)`,
          }}
        >
          <WorkspacePremium
            sx={{
              fontSize: size,
              color: "#8e24aa",
              display: "block",
            }}
          />
        </Box>
      </Tooltip>
    );
  }

  if (!effTier) return null;

  return (
    <Tooltip title={CERT_LABELS[effTier] || "Certified account"} arrow>
      <Box
        component="span"
        sx={{
          // 1em box centered on the text x-height -> pixel-perfect
          // alignment whatever the surrounding font-size/line-height.
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          height: "1em",
          width: "1em",
          ml: "0.18em",
          mr: "0.05em",
          verticalAlign: "middle",
          lineHeight: 0,
          // Optical nudge: the icon glyph sits low inside its viewBox
          transform: `translateY(${nudge}%)`,
        }}
      >
        <Verified
          sx={{
            fontSize: size,
            color: CERT_COLORS[effTier] || CERT_COLORS.plus,
            display: "block",
          }}
        />
      </Box>
    </Tooltip>
  );
};

export default CertifiedBadge;
