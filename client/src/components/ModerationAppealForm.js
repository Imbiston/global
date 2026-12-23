import { Alert, Button, Card, Stack, TextField, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { get, ref, set } from "firebase/database";
import { db } from "../firebase";
import { useModT } from "./moderationI18n";

const MAX_REASON = 500;

// Compact appeal form shown on your own profile when the account is
// suspended or banned. Writes postit/moderationAppeals/{uid}.
const ModerationAppealForm = ({ uid }) => {
  const mt = useModT();
  const [reason, setReason] = useState("");
  const [existing, setExisting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!uid) {
      setLoading(false);
      return () => {};
    }
    get(ref(db, "postit/moderationAppeals/" + uid))
      .then((snap) => {
        if (!cancelled) setExisting(snap.exists() ? snap.val() : null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  if (!uid) return null;

  const pending = existing && existing.status === "pending";
  const refused = existing && existing.status === "refused";

  const submit = async () => {
    const text = reason.trim();
    if (!text) {
      setError(mt("mod.appeal.empty"));
      return;
    }
    if (text.length > MAX_REASON) {
      setError(mt("mod.appeal.tooLong"));
      return;
    }
    setSending(true);
    setError("");
    setNotice("");
    try {
      const entry = { reason: text, at: Date.now(), status: "pending" };
      await set(ref(db, "postit/moderationAppeals/" + uid), entry);
      setExisting(entry);
      setReason("");
      setNotice(mt("mod.appeal.sent"));
    } catch (err) {
      setError(mt("mod.appeal.error"));
    } finally {
      setSending(false);
    }
  };

  return (
    <Card variant="outlined" sx={{ mt: 2, p: 2, textAlign: "left" }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        {mt("mod.appeal.formTitle")}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {mt("mod.appeal.formHelp")}
      </Typography>

      {pending ? (
        <Alert severity="info" sx={{ mt: 1 }}>
          {mt("mod.appeal.exists")}
        </Alert>
      ) : (
        <Stack spacing={1} sx={{ mt: 1 }}>
          {refused && !loading && (
            <Alert severity="warning">{mt("mod.appeal.refusedHint")}</Alert>
          )}
          <TextField
            fullWidth
            size="small"
            multiline
            minRows={2}
            maxRows={6}
            value={reason}
            placeholder={mt("mod.appeal.placeholder")}
            onChange={(e) => setReason(e.target.value)}
            inputProps={{ maxLength: MAX_REASON }}
            helperText={`${reason.length}/${MAX_REASON}`}
          />
          <Button
            variant="contained"
            size="small"
            sx={{ alignSelf: "flex-start" }}
            disabled={sending}
            onClick={submit}
          >
            {sending ? mt("mod.appeal.sending") : mt("mod.appeal.submit")}
          </Button>
        </Stack>
      )}

      {notice && (
        <Alert severity="success" sx={{ mt: 1 }}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError("")}>
          {error}
        </Alert>
      )}
    </Card>
  );
};

export default ModerationAppealForm;
