import { Box, Card, Typography } from "@mui/material";
import React from "react";
import { useNavigate } from "react-router-dom";
import Verified from "@mui/icons-material/Verified";

// Small sidebar embed teasing the certification program ("Colibri Plus").
// Clicking anywhere opens the Colibri Plus presentation page.
const CertificationPromo = () => {
  const navigate = useNavigate();
  return (
    <Card
      onClick={() => navigate("/colibri-plus")}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        px: 2,
        py: 1.5,
        cursor: "pointer",
        border: "none",
        backgroundColor: "primary.main",
        color: "#fff",
      }}
    >
      <Verified sx={{ fontSize: 26, color: "#fff" }} />
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="subtitle2"
          sx={{
            fontFamily: '"Unbounded", sans-serif',
            fontWeight: 700,
            fontSize: "0.95rem",
            lineHeight: 1.2,
            color: "#fff",
          }}
        >
          Discover Colibri Plus
        </Typography>
        <Typography
          variant="caption"
          sx={{ fontFamily: '"Rubik", sans-serif', color: "rgba(255,255,255,0.85)" }}
        >
          Stand out from the crowd
        </Typography>
      </Box>
    </Card>
  );
};

export default CertificationPromo;
