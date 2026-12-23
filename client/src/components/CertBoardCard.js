import { Box, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import {
  OFFICIAL_UID,
  isCertifiedUid,
  isLoggedIn,
  isStaff,
  fetchProfile,
} from "../helpers/authHelper";
import { revokeCertification } from "../api/users";
import { useI18n } from "../helpers/i18n";
import CertRequestCard from "./CertRequestCard";
import {
  SealCheck as Verified,
  Star,
  Trash as DeleteOutline,
  Flag,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";

const BUSINESS_COLOR = "#f5c518";

const tierOf = (v) => {
  if (v === true) return "plus";
  if (v && typeof v === "object") {
    if (v.tier === "verified" || v.tier === "gold") return "business";
    if (v.tier === "plus") return "plus";
    if (v.tier === "business") return "business";
  }
  return null;
};

// Live certification board sent by the bot in answer to "/certif".
// Pending requests reuse CertRequestCard (Accept / Refuse for staff);
// certified members can be revoked here.
const CertBoardCard = () => {
  const user = isLoggedIn();
  const { t } = useI18n();
  const [requests, setRequests] = useState([]);
  const [certified, setCertified] = useState([]);
  const [staff, setStaff] = useState(false);
  const [pseudos, setPseudos] = useState({});
  const [busyUid, setBusyUid] = useState(null);
  const [reports, setReports] = useState([]);

  useEffect(() => {
    if (!user) return;
    isStaff(user.userId || user._id).then(setStaff);
  }, [user && (user.userId || user._id)]);

  useEffect(() => {
    const unsubReq = onValue(
      ref(db, "postit/certificationRequests"),
      (snap) => {
        const list = [];
        if (snap.exists()) {
          snap.forEach((child) => {
            const v = child.val() || {};
            if (v.status === "pending") {
              list.push({
                uid: child.key,
                pseudo: v.pseudo || null,
                tier: v.tier === "gold" ? "gold" : "plus",
                status: "pending",
              });
            }
          });
        }
        setRequests(list);
      }
    );
    const unsubCert = onValue(ref(db, "certifications"), (snap) => {
      const list = [];
      if (snap.exists()) {
        snap.forEach((child) => {
          let tier = tierOf(child.val());
          // Certified team accounts are blue Verified, Global the gold Business one.
          if (isCertifiedUid(child.key)) tier = "verified";
          else if (child.key === OFFICIAL_UID) tier = "business";
          if (tier) list.push({ uid: child.key, tier });
        });
      }
      setCertified(list);
    });
    return () => {
      unsubReq();
      unsubCert();
    };
  }, []);

  // Resolve pseudos for certified members
  useEffect(() => {
    const missing = certified
      .map((c) => c.uid)
      .filter((uid) => !(uid in pseudos));
    if (!missing.length) return;
    Promise.all(
      missing.map(async (uid) => [uid, await fetchProfile(uid)])
    ).then((entries) => {
      setPseudos((prev) => {
        const next = { ...prev };
        entries.forEach(([uid, p]) => {
          next[uid] = p && p.pseudo ? p.pseudo : uid;
        });
        return next;
      });
    });
  }, [certified]);

  const handleRevoke = async (uid) => {
    setBusyUid(uid);
    await revokeCertification(user, uid);
    setBusyUid(null);
  };

  // Post reports (staff only - enforced by the database rules).
  useEffect(() => {
    if (!staff) return undefined;
    const unsub = onValue(ref(db, "postit/postReports"), (snap) => {
      const list = [];
      if (snap.exists()) {
        snap.forEach((postChild) => {
          postChild.forEach((reportChild) => {
            const v = reportChild.val() || {};
            list.push({ postId: postChild.key, uid: reportChild.key, ...v });
          });
        });
      }
      setReports(
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 20)
      );
    });
    return () => unsub();
  }, [staff]);

  return (
    <Box
      sx={{
        mt: 1,
        p: 1.5,
        borderRadius: 2,
        cornerShape: "squircle",
        border: "1px solid",
        borderColor: "rgba(29,155,240,0.5)",
        backgroundColor: "rgba(29,155,240,0.08)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
        <Verified size={18} color="#1976d2" />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {t("certBoard.title")}
        </Typography>
      </Box>

      <Typography
        variant="caption"
        sx={{ fontWeight: 700, textTransform: "uppercase", display: "block" }}
      >
        {t("certBoard.pendingRequests", { count: requests.length })}
      </Typography>
      {requests.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t("certBoard.noPendingRequests")}
        </Typography>
      ) : (
        requests.map((r) => <CertRequestCard key={r.uid} certRequest={r} />)
      )}

      <Typography
        variant="caption"
        sx={{
          fontWeight: 700,
          textTransform: "uppercase",
          display: "block",
          mt: 2,
        }}
      >
        {t("certBoard.certifiedMembers", { count: certified.length })}
      </Typography>
      {certified.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t("certBoard.noCertifiedMembers")}
        </Typography>
      ) : (
        certified.map((c) => {
          const isBusiness = c.tier === "business";
          const isVerified = c.tier === "verified";
          return (
            <Box
              key={c.uid}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                mt: 0.75,
              }}
            >
              {isBusiness ? (
                <Star size={16} color={BUSINESS_COLOR} />
              ) : (
                <Verified size={16} color="#1976d2" />
              )}
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
                @{pseudos[c.uid] || c.uid}
              </Typography>
              <Chip
                size="small"
                label={
                  isBusiness
                    ? t("certBoard.business")
                    : isVerified
                    ? t("certBoard.verified")
                    : t("certBoard.plus")
                }
                sx={{ height: 20, fontSize: 11 }}
              />
              {staff && (
                <Tooltip title={t("certBoard.revoke")}>
                  <span>
                    <IconButton
                      size="small"
                      disabled={busyUid === c.uid}
                      onClick={() => handleRevoke(c.uid)}
                      aria-label={t("certBoard.revoke")}
                      sx={{
                        color: "#d32f2f",
                        border: "1px solid",
                        borderColor: "rgba(244,33,46,0.5)",
                        "&:hover": { backgroundColor: "rgba(244,33,46,0.12)" },
                      }}
                    >
                      <DeleteOutline size={18} />
                    </IconButton>
                  </span>
                </Tooltip>
              )}
            </Box>
          );
        })
      )}

      <Typography
        variant="caption"
        sx={{
          fontWeight: 700,
          textTransform: "uppercase",
          display: "block",
          mt: 2,
        }}
      >
        {t("certBoard.postReports", { count: reports.length })}
      </Typography>
      {reports.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t("certBoard.noReports")}
        </Typography>
      ) : (
        reports.map((r) => (
          <Box
            key={r.postId + r.uid}
            sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.75 }}
          >
            <Flag size={16} color="#d32f2f" />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" noWrap>
                {t("certBoard.reportedBy", {
                  reporter: r.reporter || "?",
                  poster: r.poster || "?",
                })}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{ display: "block" }}
              >
                {r.reason}
              </Typography>
            </Box>
            <Link to={"/p/" + r.postId} style={{ fontSize: 12 }}>
              {t("certBoard.view")}
            </Link>
          </Box>
        ))
      )}
    </Box>
  );
};

export default CertBoardCard;
