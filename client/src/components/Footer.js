import { Card, Stack, Typography } from "@mui/material";
import { Box } from "@mui/system";
import React from "react";
import { Link as RouterLink } from "react-router-dom";

const Footer = () => {
  return (
    <Box pb={3}>
      <Card>
        <Typography variant="body2" color="text.secondary">
          <RouterLink to="/privacy">Privacy Policy</RouterLink>
          {" · "}
          <RouterLink to="/terms">Terms of Service</RouterLink>
          {" · "}
          <RouterLink to="/cookies">Cookie Policy</RouterLink>
        </Typography>
      </Card>
    </Box>
  );
};

export default Footer;
