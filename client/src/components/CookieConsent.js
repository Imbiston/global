import { Button, Paper, Stack, Typography } from "@mui/material";
import React, { useState } from "react";
import { Link } from "react-router-dom";

const CONSENT_KEY = "cookieConsent";

const CookieConsent = () => {
  const [visible, setVisible] = useState(
    () => !localStorage.getItem(CONSENT_KEY)
  );

  if (!visible) return null;

  const handleChoice = (choice) => {
    localStorage.setItem(CONSENT_KEY, choice);
    setVisible(false);
  };

  return (
    <Paper
      elevation={6}
      sx={{
        position: "fixed",
        bottom: 16,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 1300,
        p: 2,
        maxWidth: 560,
        width: "calc(100% - 32px)",
      }}
    >
      <Stack spacing={1.5}>
        <Typography variant="subtitle1">
          We use cookies & local storage
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Colibri uses essential local storage to keep you logged in. No
          advertising or tracking cookies. See our{" "}
          <Link to="/cookies">Cookie Policy</Link>.
        </Typography>
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          <Button size="small" onClick={() => handleChoice("declined")}>
            Decline
          </Button>
          <Button
            size="small"
            variant="contained"
            onClick={() => handleChoice("accepted")}
          >
            Accept
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
};

export default CookieConsent;
