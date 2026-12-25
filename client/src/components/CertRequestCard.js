import { Box, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn, isStaff } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import { reviewCertificationRequest } from "../api/users";
import { safeHttpUrl } from "../helpers/safeUrl";
import {
  SealCheck as Verified,
  Buildings as BusinessIcon,
  CheckCircle,
  XCircle as Cancel,
} from "@phosphor-icons/react";
import { REASON_LABELS } from "../helpers/certRules";

const BUSINESS_COLOR = "#f5c518";

const STATUS_LABELS = {
  pending: "certRequest.status.pending",
  accepted: "certRequest.status.accepted",
  refused: "certRequest.status.refused",
};

// Card rendered inside a bot message carrying certRequest payload.
// Shows live status from certificationRequests/{uid}; staff get
// Accept / Refuse buttons while the request is pending.
const CertRequestCard = ({ certRequest }) => {
  const user = isLoggedIn();
  const { t } = useI18n();
  const [status, setStatus] = useState(certRequest.status || "pending");
  const [staff, setStaff] = useState(false);
  const [busy, setBusy] = useState(false);

  const applicantUid = certRequest.uid;
  const tier = certRequest.tier === "gold" || certRequest.tier === "verified" ? "business" : "plus";

  useEffect(() => {
    if (!applicantUid) return;
    const unsub = onValue(
      ref(db, `postit/certificationRequests/${applicantUid}`),
      (snap) => {
        if (snap.exists() && snap.val().status) {
          setStatus(snap.val().status);
        }
      }
    );
    return () => unsub();
  }, [applicantUid]);

  useEffect(() => {
    if (!user) return;
    isStaff(user.userId || user._id).then(setStaff);
  }, [user && (user.userId || user._id)]);

  const handleReview = async (accept) => {
    setBusy(true);
    await reviewCertificationRequest(user, applicantUid, tier, accept);
    setBusy(false);
  };

  const isBusinessTier = tier === "business";

  return (
    <Box
      sx={{
        mt: 1,
        p: 1.5,
        borderRadius: 2,
        cornerShape: "squircle",
        border: "1px solid",
        borderColor: isBusinessTier ? "rgba(245,179,1,0.5)" : "rgba(29,155,240,0.5)",
        backgroundColor: isBusinessTier
          ? "rgba(245,179,1,0.08)"
          : "rgba(29,155,240,0.08)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.5 }}>
        {isBusinessTier ? (
          <BusinessIcon size={18} color={BUSINESS_COLOR} />
        ) : (
          <Verified size={18} color="#1976d2" />
        )}
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {isBusinessTier
            ? t("certRequest.applicationBusiness")
            : t("certRequest.applicationPlus")}
        </Typography>
      </Box>
      <Typography variant="caption" color="text.secondary">
        {certRequest.pseudo ? `@${certRequest.pseudo}` : applicantUid}
      </Typography>

      {certRequest.reason && (
        <Box sx={{ mt: 1 }}>
          <Typography variant="caption" sx={{ fontWeight: 700, display: "block" }}>
            {t("certRequest.reason", {
              reason: REASON_LABELS[certRequest.reason] || certRequest.reason,
            })}
          </Typography>
          {certRequest.proofs && certRequest.proofs.details && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {certRequest.proofs.details}
            </Typography>
          )}
          {certRequest.proofs &&
            Array.isArray(certRequest.proofs.links) &&
            certRequest.proofs.links.map((link, i) => {
              // Applicant-provided: only http(s) may become a clickable link.
              const safe = /^https?:\/\//i.test(String(link || ""));
              return (
                <Typography
                  key={i}
                  variant="caption"
                  {...(safe
                    ? {
                        component: "a",
                        href: link,
                        target: "_blank",
                        rel: "noopener noreferrer",
                      }
                    : {})}
                  sx={{
                    display: "block",
                    color: safe ? "primary.main" : "text.secondary",
                    wordBreak: "break-all",
                  }}
                >
                  {link}
                </Typography>
              );
            })}
          {certRequest.proofs && certRequest.proofs.website && (
            <Typography
              variant="caption"
              {...(safeHttpUrl(certRequest.proofs.website)
                ? {
                    component: "a",
                    href: safeHttpUrl(certRequest.proofs.website),
                    target: "_blank",
                    rel: "noopener noreferrer",
                  }
                : {})}
              sx={{
                display: "block",
                color: "primary.main",
                fontWeight: 700,
                wordBreak: "break-all",
              }}
            >
              {t("certRequest.officialSite", {
                website: certRequest.proofs.website,
              })}
            </Typography>
          )}
        </Box>
      )}

      <Box sx={{ mt: 1, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Chip
          size="small"
          label={STATUS_LABELS[status] ? t(STATUS_LABELS[status]) : status}
          color={
            status === "accepted"
              ? "success"
              : status === "refused"
              ? "error"
              : "default"
          }
          variant={status === "pending" ? "outlined" : "filled"}
        />

        {staff && status === "pending" && (
          <>
            <Tooltip title={t("certRequest.approve")}>
              <span>
                <IconButton
                  size="small"
                  disabled={busy}
                  onClick={() => handleReview(true)}
                  aria-label={t("certRequest.approveAria")}
                  sx={{
                    color: "#2e7d32",
                    border: "1px solid",
                    borderColor: "rgba(0,186,124,0.5)",
                    "&:hover": { backgroundColor: "rgba(0,186,124,0.12)" },
                  }}
                >
                  <CheckCircle size={20} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={t("certRequest.reject")}>
              <span>
                <IconButton
                  size="small"
                  disabled={busy}
                  onClick={() => handleReview(false)}
                  aria-label={t("certRequest.rejectAria")}
                  sx={{
                    color: "#d32f2f",
                    border: "1px solid",
                    borderColor: "rgba(244,33,46,0.5)",
                    "&:hover": { backgroundColor: "rgba(244,33,46,0.12)" },
                  }}
                >
                  <Cancel size={20} />
                </IconButton>
              </span>
            </Tooltip>
          </>
        )}
      </Box>
    </Box>
  );
};

export default CertRequestCard;
