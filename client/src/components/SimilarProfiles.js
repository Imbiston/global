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
      <Box sx={{ overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
        <Box
          sx={{
            display: "flex",
            gap: 1,
            minWidth: "max-content",
          }}
        >
          {people.map((person, index) => (
            <Stack
              key={person.uid}
              component={Link}
              to={"/@" + person.username}
              sx={{
                width: 76,
                flexShrink: 0,
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <UserAvatar
                username={person.username}
                width={56}
                height={56}
              />
              <Typography
                variant="caption"
                noWrap
                sx={{ maxWidth: "100%", fontWeight: 600 }}
              >
                @{person.username}
              </Typography>
            </Stack>
          ))}
        </Box>
      </Box>
    </Box>
  );
};

export default SimilarProfiles;
