import { Box, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn, isStaff, fetchProfile } from "../helpers/authHelper";
import { revokeCertification } from "../api/users";
import CertRequestCard from "./CertRequestCard";
import Verified from "@mui/icons-material/Verified";
import Star from "@mui/icons-material/Star";
import DeleteOutline from "@mui/icons-material/DeleteOutline";

const GOLD = "#f5b301";

const tierOf = (v) => {
  if (v === true) return "plus";
  if (v && typeof v === "object") {
    if (v.tier === "verified") return "verified";
    if (v.tier === "plus") return "plus";
  }
  return null;
};

// Live certification board sent by the bot in answer to "/certif".
// Pending requests reuse CertRequestCard (Accept / Refuse for staff);
// certified members can be revoked here.
const CertBoardCard = () => {
  const user = isLoggedIn();
  const [requests, setRequests] = useState([]);
  const [certified, setCertified] = useState([]);
  const [staff, setStaff] = useState(false);
  const [pseudos, setPseudos] = useState({});
  const [busyUid, setBusyUid] = useState(null);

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
          const tier = tierOf(child.val());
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

  return (
    <Box
      sx={{
        mt: 1,
        p: 1.5,
        borderRadius: 2,
        border: "1px solid",
        borderColor: "rgba(29,155,240,0.5)",
        backgroundColor: "rgba(29,155,240,0.08)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
        <Verified sx={{ fontSize: 18, color: "#1d9bf0" }} />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Certification dashboard
        </Typography>
      </Box>

      <Typography
        variant="caption"
        sx={{ fontWeight: 700, textTransform: "uppercase", display: "block" }}
      >
        Pending requests ({requests.length})
      </Typography>
      {requests.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          No pending requests.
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
        Certified members ({certified.length})
      </Typography>
      {certified.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          No certified members.
        </Typography>
      ) : (
        certified.map((c) => {
          const isGold = c.tier === "verified";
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
              {isGold ? (
                <Star sx={{ fontSize: 16, color: GOLD }} />
              ) : (
                <Verified sx={{ fontSize: 16, color: "#1d9bf0" }} />
              )}
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
                @{pseudos[c.uid] || c.uid}
              </Typography>
              <Chip
                size="small"
                label={isGold ? "Gold" : "Plus"}
                sx={{ height: 20, fontSize: 11 }}
              />
              {staff && (
                <Tooltip title="Revoke certification">
                  <span>
                    <IconButton
                      size="small"
                      disabled={busyUid === c.uid}
                      onClick={() => handleRevoke(c.uid)}
                      aria-label="Revoke certification"
                      sx={{
                        color: "#f4212e",
                        border: "1px solid",
                        borderColor: "rgba(244,33,46,0.5)",
                        "&:hover": { backgroundColor: "rgba(244,33,46,0.12)" },
                      }}
                    >
                      <DeleteOutline sx={{ fontSize: 18 }} />
                    </IconButton>
                  </span>
                </Tooltip>
              )}
            </Box>
          );
        })
      )}
    </Box>
  );
};

export default CertBoardCard;
