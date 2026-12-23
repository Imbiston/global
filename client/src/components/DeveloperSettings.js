import { Alert, Box, Chip, Stack, Typography } from "@mui/material";
import React from "react";
import { Code, ShieldCheck, Sparkle } from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";
import { SettingsSection } from "./settings/SettingsUI";

// Developer program (beta, early access for certified accounts).
// Only explains the "Sign in with Global" concept: no fake button, the
// authorization server is not open yet.
const DeveloperSettings = () => {
  const { t } = useI18n();

  return (
    <Stack spacing={0}>
      <SettingsSection
        title={
          <Stack direction="row" spacing={1} alignItems="center">
            <Code size={20} color="#1976d2" />
            <span>{t("developer.title")}</span>
          </Stack>
        }
        description={t("developer.subtitle")}
      >
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
          <Chip
            size="small"
            color="primary"
            icon={<Sparkle size={14} weight="fill" />}
            label={t("developer.earlyAccess")}
          />
          <Chip size="small" label="Beta" />
          <Chip size="small" icon={<ShieldCheck size={14} />} label="OAuth 2.0 + PKCE" />
        </Stack>
      </SettingsSection>

      <SettingsSection
        title={t("developer.signInTitle")}
        description={t("developer.signInDesc")}
      >
        <Alert severity="info" sx={{ borderRadius: 2, cornerShape: "squircle" }}>
          {t("developer.comingSoon")}
        </Alert>
        <Box sx={{ mt: 1.5 }}>
          <Typography variant="body2" color="text.secondary">
            {t("developer.securityNote")}
          </Typography>
        </Box>
      </SettingsSection>

      <SettingsSection
        title={t("developer.howTitle")}
        description={t("developer.howDesc")}
        last
      >
        <Stack component="ol" spacing={0.75} sx={{ pl: 2.5, m: 0, color: "text.secondary" }}>
          <li>{t("developer.howStep1")}</li>
          <li>{t("developer.howStep2")}</li>
          <li>{t("developer.howStep3")}</li>
          <li>{t("developer.howStep4")}</li>
        </Stack>
      </SettingsSection>
    </Stack>
  );
};

export default DeveloperSettings;
