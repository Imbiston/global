import {
  Alert,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { ChatCircleText } from "@phosphor-icons/react";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get, ref, update } from "firebase/database";
import Moment from "react-moment";
import { db } from "../firebase";
import { friendlyError } from "../helpers/errorMessages";
import { useModT } from "./moderationI18n";

// Staff review of postit/moderationAppeals/{uid}. Each entry is
// { reason, at, status, decidedAt?, decidedBy? }.
const ModerationAppeals = ({ user, onNotice, onError, logAction }) => {
  const mt = useModT();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const snap = await get(ref(db, "postit/moderationAppeals"));
      const entries = [];
      if (snap.exists()) {
        snap.forEach((child) => {
          entries.push({ uid: child.key, ...(child.val() || {}) });
        });
      }
      const pending = entries
        .filter((entry) => entry.status === "pending")
        .sort((a, b) => (a.at || 0) - (b.at || 0));

      const enriched = await Promise.all(
        pending.map(async (entry) => {
          const [modSnap, pseudoSnap] = await Promise.all([
            get(ref(db, "postit/moderation/" + entry.uid)).catch(() => null),
            get(ref(db, "profils/" + entry.uid + "/pseudo")).catch(() => null),
          ]);
          return {
            ...entry,
            moderation: (modSnap && modSnap.exists() && modSnap.val()) || {},
            pseudo:
              (pseudoSnap && pseudoSnap.exists() && pseudoSnap.val()) ||
              entry.uid,
          };
        })
      );
      setRows(enriched);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const decide = async (entry, accept) => {
    if (!user || !user.userId) return;
    setBusy(entry.uid);
    setError("");
    try {
      await update(ref(db, "postit/moderationAppeals/" + entry.uid), {
        status: accept ? "accepted" : "refused",
        decidedAt: Date.now(),
        decidedBy: user.userId,
      });
      if (logAction) {
        await logAction({
          action: accept ? "appeal_accept" : "appeal_refuse",
          targetUid: entry.uid,
          detail: String(entry.reason || "").slice(0, 200),
        });
      }
      setRows((prev) => prev.filter((row) => row.uid !== entry.uid));
      if (onNotice) {
        onNotice(mt(accept ? "mod.appeals.accepted" : "mod.appeals.refused"));
      }
    } catch (err) {
      const message = mt("mod.appeals.error");
      setError(message);
      if (onError) onError(message);
    } finally {
      setBusy("");
    }
  };

  return (
    <Card sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <ChatCircleText size={20} />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {mt("mod.appeals.title")}
        </Typography>
        {!loading && rows.length > 0 && (
          <Chip
            size="small"
            color="warning"
            label={mt("mod.appeals.pending", { count: rows.length })}
          />
        )}
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 1 }} onClose={() => setError("")}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Stack direction="row" spacing={1} alignItems="center">
          <CircularProgress size={16} />
          <Typography variant="body2" color="text.secondary">
            {mt("mod.audit.loading")}
          </Typography>
        </Stack>
      ) : rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {mt("mod.appeals.empty")}
        </Typography>
      ) : (
        <Stack spacing={1.5} divider={<Divider flexItem />}>
          {rows.map((entry) => {
            const suspended = entry.moderation.suspended === true;
            const banned = entry.moderation.banned === true;
            const status = banned
              ? mt("mod.appeals.banned")
              : suspended
              ? mt("mod.appeals.suspended")
              : mt("mod.appeals.none");
            return (
              <Stack key={entry.uid} spacing={1}>
                <Stack
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  flexWrap="wrap"
                  justifyContent="space-between"
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography sx={{ fontWeight: 700 }}>
                      @{entry.pseudo}
                    </Typography>
                    <Chip
                      size="small"
                      color={banned ? "error" : suspended ? "warning" : "default"}
                      label={status}
                    />
                    <Typography variant="caption" color="text.secondary">
                      · <Moment fromNow>{entry.at}</Moment>
                    </Typography>
                  </Stack>
                  <Button
                    size="small"
                    component={Link}
                    to={`/@${entry.pseudo}`}
                  >
                    {mt("mod.appeals.openProfile")}
                  </Button>
                </Stack>

                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                  <strong>{mt("mod.appeals.reason")} :</strong>{" "}
                  {entry.reason || "—"}
                </Typography>

                {(suspended || banned) && (
                  <Alert severity="info" sx={{ py: 0.5 }}>
                    {banned && entry.moderation.bannedReason ? (
                      <div>
                        {mt("mod.appeals.bannedReason", {
                          reason: entry.moderation.bannedReason,
                        })}
                      </div>
                    ) : null}
                    {suspended && entry.moderation.suspendedReason ? (
                      <div>
                        {mt("mod.appeals.suspendedReason", {
                          reason: entry.moderation.suspendedReason,
                        })}
                      </div>
                    ) : null}
                  </Alert>
                )}

                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    disabled={busy === entry.uid}
                    onClick={() => decide(entry, true)}
                  >
                    {mt("mod.appeals.accept")}
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    color="error"
                    disabled={busy === entry.uid}
                    onClick={() => decide(entry, false)}
                  >
                    {mt("mod.appeals.refuse")}
                  </Button>
                </Stack>
              </Stack>
            );
          })}
        </Stack>
      )}
    </Card>
  );
};

export default ModerationAppeals;
