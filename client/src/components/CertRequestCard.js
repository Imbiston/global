import { Box, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn, isStaff } from "../helpers/authHelper";
import { reviewCertificationRequest } from "../api/users";
import Verified from "@mui/icons-material/Verified";
import Star from "@mui/icons-material/Star";
import CheckCircle from "@mui/icons-material/CheckCircle";
import Cancel from "@mui/icons-material/Cancel";
import { REASON_LABELS } from "../helpers/certRules";

const GOLD = "#f5b301";

const STATUS_LABELS = {
  pending: "Under review",
  accepted: "Accepted",
  refused: "Refused",
};

// Card rendered inside a bot message carrying certRequest payload.
// Shows live status from certificationRequests/{uid}; staff get
// Accept / Refuse buttons while the request is pending.
const CertRequestCard = ({ certRequest }) => {
  const user = isLoggedIn();
  const [status, setStatus] = useState(certRequest.status || "pending");
  const [staff, setStaff] = useState(false);
  const [busy, setBusy] = useState(false);

  const applicantUid = certRequest.uid;
  const tier = certRequest.tier === "gold" ? "gold" : "plus";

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

  const isGoldTier = tier === "gold";

  return (
    <Box
      sx={{
        mt: 1,
        p: 1.5,
        borderRadius: 2,
        border: "1px solid",
        borderColor: isGoldTier ? "rgba(245,179,1,0.5)" : "rgba(29,155,240,0.5)",
        backgroundColor: isGoldTier
          ? "rgba(245,179,1,0.08)"
          : "rgba(29,155,240,0.08)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.5 }}>
        {isGoldTier ? (
          <Star sx={{ fontSize: 18, color: GOLD }} />
        ) : (
          <Verified sx={{ fontSize: 18, color: "#1d9bf0" }} />
        )}
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {tier === "gold" ? "Colibri Gold" : "Colibri Plus"} application
        </Typography>
      </Box>
      <Typography variant="caption" color="text.secondary">
        {certRequest.pseudo ? `@${certRequest.pseudo}` : applicantUid}
      </Typography>

      {certRequest.reason && (
        <Box sx={{ mt: 1 }}>
          <Typography variant="caption" sx={{ fontWeight: 700, display: "block" }}>
            Reason: {REASON_LABELS[certRequest.reason] || certRequest.reason}
          </Typography>
          {certRequest.proofs && certRequest.proofs.details && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {certRequest.proofs.details}
            </Typography>
          )}
          {certRequest.proofs &&
            Array.isArray(certRequest.proofs.links) &&
            certRequest.proofs.links.map((link, i) => (
              <Typography
                key={i}
                variant="caption"
                component="a"
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ display: "block", color: "primary.main", wordBreak: "break-all" }}
              >
                {link}
              </Typography>
            ))}
          {certRequest.proofs && certRequest.proofs.website && (
            <Typography
              variant="caption"
              component="a"
              href={certRequest.proofs.website}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ display: "block", color: "primary.main", fontWeight: 700, wordBreak: "break-all" }}
            >
              Official site: {certRequest.proofs.website}
            </Typography>
          )}
        </Box>
      )}

      <Box sx={{ mt: 1, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Chip
          size="small"
          label={STATUS_LABELS[status] || status}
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
            <Tooltip title="Approve application">
              <span>
                <IconButton
                  size="small"
                  disabled={busy}
                  onClick={() => handleReview(true)}
                  aria-label="Approve certification request"
                  sx={{
                    color: "#00ba7c",
                    border: "1px solid",
                    borderColor: "rgba(0,186,124,0.5)",
                    "&:hover": { backgroundColor: "rgba(0,186,124,0.12)" },
                  }}
                >
                  <CheckCircle sx={{ fontSize: 20 }} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Reject application">
              <span>
                <IconButton
                  size="small"
                  disabled={busy}
                  onClick={() => handleReview(false)}
                  aria-label="Reject certification request"
                  sx={{
                    color: "#f4212e",
                    border: "1px solid",
                    borderColor: "rgba(244,33,46,0.5)",
                    "&:hover": { backgroundColor: "rgba(244,33,46,0.12)" },
                  }}
                >
                  <Cancel sx={{ fontSize: 20 }} />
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
