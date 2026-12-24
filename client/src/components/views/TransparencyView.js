import {
  Box,
  Card,
  Container,
  Divider,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import Navbar from "../Navbar";
import Footer from "../Footer";

// Quiet, public aggregate figures. No identity, no analytics, no promotion.
const TransparencyView = () => {
  const [stats, setStats] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && typeof data === "object") setStats(data);
        else setUnavailable(true);
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const figures = [
    { label: "Members", value: stats?.members },
    {
      label: "Online now",
      value: stats?.online,
      note: stats?.partial ? "Estimated from a sample of profiles" : null,
    },
    { label: "Posts", value: stats?.posts },
  ];

  const generated = stats?.generatedAt
    ? new Date(stats.generatedAt).toLocaleString()
    : null;

  return (
    <Container component="main">
      <Navbar />
      <Card sx={{ my: 0, p: { xs: 2, sm: 3 } }}>
        <Stack spacing={2.5}>
          <Typography variant="h4" sx={{ fontWeight: 800 }}>
            Transparency
          </Typography>
          <Typography color="text.secondary" sx={{ lineHeight: 1.7 }}>
            Public aggregate figures about Global. No username, user ID, email
            or profile content is shown or collected on this page.
          </Typography>

          {unavailable ? (
            <Typography variant="body2" color="text.secondary">
              Statistics are temporarily unavailable.
            </Typography>
          ) : (
            <>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1.5}
              >
                {figures.map((item) => (
                  <Box
                    key={item.label}
                    sx={{
                      flex: 1,
                      p: 2,
                      borderRadius: 2,
                      cornerShape: "squircle",
                      bgcolor: "action.hover",
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: "block", fontWeight: 700 }}
                    >
                      {item.label}
                    </Typography>
                    {item.value === undefined ? (
                      <Skeleton variant="text" width={64} height={40} />
                    ) : (
                      <Typography
                        variant="h4"
                        sx={{
                          fontWeight: 800,
                          color: "primary.main",
                          mt: 0.5,
                        }}
                      >
                        {Number(item.value).toLocaleString()}
                      </Typography>
                    )}
                    {item.note && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mt: 0.5 }}
                      >
                        {item.note}
                      </Typography>
                    )}
                  </Box>
                ))}
              </Stack>
              {generated && (
                <Typography variant="caption" color="text.secondary">
                  Generated on {generated}.
                </Typography>
              )}
            </>
          )}

          <Divider />

          <Typography color="text.secondary" sx={{ lineHeight: 1.7 }}>
            Moderation figures are not published here: reports and sanctions
            are private records restricted to the moderation team, so this page
            does not show a partial or misleading count. Decisions and appeal
            rules are described in the Terms of Service and Legal Notice.
          </Typography>
          <Typography color="text.secondary" sx={{ lineHeight: 1.7 }}>
            Global runs no advertising trackers, no cross-site analytics and no
            non-essential cookies. Details on data handling and local storage
            are in the Privacy Policy (/privacy) and Cookie Policy (/cookies).
          </Typography>
          <Typography variant="caption" color="text.secondary">
            The same aggregates are exposed read-only at GET /api/v1/stats.
          </Typography>
        </Stack>
      </Card>
      <Footer />
    </Container>
  );
};

export default TransparencyView;
