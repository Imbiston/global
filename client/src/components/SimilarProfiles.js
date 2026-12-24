import { Box, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import UserAvatar from "./UserAvatar";
import { getSimilarProfiles } from "../api/similarProfiles";
import { useI18n } from "../helpers/i18n";

// Similar profiles band shown on profile pages.
// Scrolling is now manual (click/drag) — no auto-loop.
const SimilarProfiles = ({ uid }) => {
  const { t } = useI18n();
  const [people, setPeople] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (!uid) {
      setPeople([]);
      return undefined;
    }
    getSimilarProfiles(uid, 12)
      .then((list) => {
        if (!cancelled) setPeople(list || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [uid]);

  if (people.length < 2) return null;

  return (
    <Box
      sx={{
        py: 1.25,
        borderBottom: "1px solid",
        borderColor: "divider",
      }}
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 800, px: 2, mb: 1 }}>
        {t("profile.similarAccounts")}
      </Typography>
      <Box
        sx={{
          overflowX: "auto",
          px: 2,
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        <Box
          sx={{
            display: "flex",
            gap: 0,
            minWidth: "max-content",
          }}
        >
          {people.map((person) => (
            <Stack
              key={person.uid}
              component={Link}
              to={"/@" + person.username}
              direction="row"
              alignItems="center"
              spacing={0.75}
              sx={{
                maxWidth: 180,
                flexShrink: 0,
                textDecoration: "none",
                color: "inherit",
                borderRadius: 2,
                cornerShape: "squircle",
                px: 0.75,
                py: 0.75,
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <UserAvatar
                username={person.username}
                width={44}
                height={44}
              />
              <Stack spacing={0} sx={{ minWidth: 0, maxWidth: 120 }}>
                <Typography
                  variant="body2"
                  noWrap
                  sx={{ fontWeight: 700, lineHeight: 1.2 }}
                >
                  {person.username}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ fontSize: 12.5, lineHeight: 1.2 }}
                >
                  @{(person.wouaffId || "").replace(/^@/, "") || person.username}
                </Typography>
              </Stack>
            </Stack>
          ))}
        </Box>
      </Box>
    </Box>
  );
};

export default SimilarProfiles;
