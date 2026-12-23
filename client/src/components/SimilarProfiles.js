import { Box, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import UserAvatar from "./UserAvatar";
import { getSimilarProfiles } from "../api/similarProfiles";
import { useI18n } from "../helpers/i18n";

// TikTok-style band: similar profiles scrolling horizontally on their own.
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

  // Duplicated once for a seamless loop (-50%).
  const loop = [...people, ...people];
  const duration = Math.max(20, people.length * 4);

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
      <Box sx={{ overflow: "hidden", position: "relative" }}>
        <Box
          className="similar-track"
          sx={{
            display: "flex",
            width: "max-content",
            px: 2,
            animation: `similarScroll ${duration}s linear infinite`,
            "&:hover": { animationPlayState: "paused" },
          }}
        >
          {loop.map((person, index) => {
            const duplicate = index >= people.length;
            return (
              <Stack
                key={person.uid + "-" + index}
                component={Link}
                to={"/@" + person.username}
                aria-hidden={duplicate ? "true" : undefined}
                tabIndex={duplicate ? -1 : 0}
                spacing={0.5}
                alignItems="center"
                sx={{
                  width: 76,
                  mr: 1,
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
            );
          })}
        </Box>
      </Box>
    </Box>
  );
};

export default SimilarProfiles;
