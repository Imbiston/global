import { Card, Chip, CircularProgress, Stack, Typography } from "@mui/material";
import { ClockCounterClockwise } from "@phosphor-icons/react";
import React, { useEffect, useState } from "react";
import { get, limitToLast, orderByChild, query, ref } from "firebase/database";
import Moment from "react-moment";
import { db } from "../firebase";
import { friendlyError } from "../helpers/errorMessages";
import { useModT } from "./moderationI18n";

const AUDIT_LIMIT = 20;

// Last staff actions, read from postit/auditLog (staff-only in the rules).
const ModerationAuditLog = ({ refreshKey = 0 }) => {
  const mt = useModT();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const snap = await get(
          query(
            ref(db, "postit/auditLog"),
            orderByChild("at"),
            limitToLast(AUDIT_LIMIT)
          )
        );
        const rows = [];
        if (snap.exists()) {
          snap.forEach((child) => {
            rows.push({ id: child.key, ...(child.val() || {}) });
          });
        }
        rows.sort((a, b) => (b.at || 0) - (a.at || 0));
        if (!cancelled) setEntries(rows);
      } catch (err) {
        if (!cancelled) setError(friendlyError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <Card sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <ClockCounterClockwise size={20} />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {mt("mod.audit.title")}
        </Typography>
      </Stack>

      {loading ? (
        <Stack direction="row" spacing={1} alignItems="center">
          <CircularProgress size={16} />
          <Typography variant="body2" color="text.secondary">
            {mt("mod.audit.loading")}
          </Typography>
        </Stack>
      ) : error ? (
        <Typography variant="body2" color="error">
          {error}
        </Typography>
      ) : entries.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {mt("mod.audit.empty")}
        </Typography>
      ) : (
        <Stack spacing={1}>
          {entries.map((entry) => (
            <Stack
              key={entry.id}
              direction="row"
              spacing={1}
              alignItems="flex-start"
              justifyContent="space-between"
              sx={{
                p: 1,
                borderRadius: 1,
                bgcolor: "action.hover",
              }}
            >
              <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                  <Chip
                    size="small"
                    label={mt("mod.action." + entry.action) || entry.action}
                  />
                  {entry.actorPseudo ? (
                    <Typography variant="caption" color="text.secondary">
                      {mt("mod.audit.by", { name: entry.actorPseudo })}
                    </Typography>
                  ) : null}
                </Stack>
                {entry.targetUid ? (
                  <Typography variant="caption" color="text.secondary">
                    {mt("mod.audit.target", { uid: entry.targetUid })}
                  </Typography>
                ) : null}
                {entry.detail ? (
                  <Typography variant="body2" sx={{ wordBreak: "break-word" }}>
                    {entry.detail}
                  </Typography>
                ) : null}
              </Stack>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ whiteSpace: "nowrap" }}
              >
                <Moment fromNow>{entry.at}</Moment>
              </Typography>
            </Stack>
          ))}
        </Stack>
      )}
    </Card>
  );
};

export default ModerationAuditLog;
