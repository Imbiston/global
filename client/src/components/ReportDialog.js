import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from "@mui/material";
import React, { useState } from "react";
import { useI18n } from "../helpers/i18n";

// Categories offered when reporting content or an account.
export const REPORT_REASONS = [
  "harassment",
  "impersonation",
  "spam",
  "inappropriate",
  "threats",
  "scam",
  "misinformation",
  "other",
];

// English labels: the stored reason must stay readable for the moderators.
const EN_LABELS = {
  harassment: "Harassment",
  impersonation: "Impersonation",
  spam: "Spam",
  inappropriate: "Inappropriate content",
  threats: "Threats or intimidation",
  scam: "Scam",
  misinformation: "Harmful misinformation",
  other: "Other",
};

export const formatReportReason = (reasonKey, details) => {
  const label = EN_LABELS[reasonKey] || EN_LABELS.other;
  const clean = String(details || "").trim();
  return (clean ? `${label} - ${clean}` : label).slice(0, 200);
};

const ReportDialog = ({ open, target, onClose, onConfirm, busy = false }) => {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");

  const close = () => {
    if (busy) return;
    setReason("");
    setDetails("");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      fullWidth
      maxWidth="xs"
      PaperProps={{ sx: { borderRadius: 2, cornerShape: "squircle" } }}
    >
      <DialogTitle sx={{ fontWeight: 800 }}>{t("report.title")}</DialogTitle>
      <DialogContent dividers>
        {target && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {target}
          </Typography>
        )}
        <RadioGroup
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        >
          {REPORT_REASONS.map((key) => (
            <FormControlLabel
              key={key}
              value={key}
              control={<Radio size="small" />}
              label={t("report.reason." + key)}
              sx={{ "& .MuiFormControlLabel-label": { fontSize: 14.5 } }}
            />
          ))}
        </RadioGroup>
        <TextField
          fullWidth
          multiline
          minRows={2}
          size="small"
          label={t("report.details")}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          inputProps={{ maxLength: 140 }}
          helperText={t("report.detailsHelp")}
          sx={{ mt: 1.5 }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.5 }}>
        <Button onClick={close} sx={{ textTransform: "none" }}>
          {t("report.cancel")}
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={!reason || busy}
          onClick={() => onConfirm(reason, details)}
          sx={{ textTransform: "none", fontWeight: 700 }}
        >
          {busy ? t("report.sending") : t("report.submit")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ReportDialog;
