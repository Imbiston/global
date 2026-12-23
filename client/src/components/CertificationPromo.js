import { Box, Card, Typography } from "@mui/material";
import React from "react";
import { useNavigate } from "react-router-dom";
import { SealCheck as Verified } from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";

// Small sidebar embed teasing the certification program ("Global Plus").
// Clicking anywhere opens the Global Plus presentation page.
const CertificationPromo = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <Card
      className="promo-plus"
      onClick={() => navigate("/colibri-plus")}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        px: 2,
        py: 2,
        cursor: "pointer",
        border: "none",
        backgroundColor: "primary.main",
        color: "#fff",
      }}
    >
      <Verified size={36} color="#fff" weight="fill" style={{ flexShrink: 0 }} />
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="subtitle1"
          sx={{
            fontFamily: '"Unbounded", sans-serif',
            fontWeight: 700,
            fontSize: "0.98rem",
            lineHeight: 1.2,
            color: "#fff",
            whiteSpace: "nowrap",
          }}
        >
          {t("promo.discoverPlus")}
        </Typography>
        <Typography
          variant="body2"
          sx={{
            fontFamily: '"Rubik", sans-serif',
            color: "rgba(255,255,255,0.85)",
            whiteSpace: "nowrap",
            fontSize: "0.82rem",
          }}
        >
          {t("promo.standOut")}
        </Typography>
      </Box>
    </Card>
  );
};

export default CertificationPromo;
