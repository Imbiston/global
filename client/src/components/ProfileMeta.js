import { Box, Link as MuiLink, Stack, Tooltip, Typography } from "@mui/material";
import { CalendarBlank, EnvelopeSimple, Globe, MapPin } from "@phosphor-icons/react";
import React from "react";
import { prettyWebsite } from "../helpers/validation";
import { safeHttpUrl } from "../helpers/safeUrl";
import { useI18n } from "../helpers/i18n";
import { isOfficialUsername } from "../helpers/authHelper";

// Location + personal website + join date line shown on profiles.
const ProfileMeta = ({ user, center = false, sx }) => {
  const { t } = useI18n();
  const location = [user.city, user.country].filter(Boolean).join(", ");
  const website = safeHttpUrl(user.website);
  const websiteLabel = website ? prettyWebsite(website) : "";
  // Contact email: only shown on the official Global account.
  const contactEmail =
    isOfficialUsername(user.username) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.contactEmail || "")
      ? user.contactEmail
      : "";

  const FALLBACK_JOINED = new Date("2024-01-01T00:00:00Z").getTime();
  const joinedAt = Number(user.createdAt) > 0 ? Number(user.createdAt) : FALLBACK_JOINED;
  const joinedDate = new Date(joinedAt);
  const joinedLabel = t("profileMeta.joined", {
    date: joinedDate.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    }),
  });

  if (!location && !website && !joinedLabel && !contactEmail) return null;

  return (
    <Stack
      direction="row"
      spacing={2}
      alignItems="center"
      flexWrap="wrap"
      justifyContent={center ? "center" : "flex-start"}
      sx={{ mt: 0.75, ...sx }}
    >
      {location && (
        <Stack
          direction="row"
          spacing={0.5}
          alignItems="center"
          sx={{ color: "text.secondary", minWidth: 0 }}
        >
          <MapPin size={16} />
          <Typography variant="body2" sx={{ wordBreak: "break-word" }}>
            {location}
          </Typography>
        </Stack>
      )}

      {contactEmail && (
        <MuiLink
          href={"mailto:" + contactEmail}
          variant="body2"
          underline="hover"
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.5,
            fontWeight: 600,
            minWidth: 0,
          }}
        >
          <EnvelopeSimple size={16} />
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            {contactEmail}
          </Box>
        </MuiLink>
      )}

      {website && (
        <MuiLink
          href={website}
          target="_blank"
          rel="nofollow ugc noopener noreferrer"
          underline="hover"
          variant="body2"
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.5,
            fontWeight: 600,
            minWidth: 0,
          }}
        >
          <Globe size={16} />
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            {websiteLabel}
          </Box>
        </MuiLink>
      )}

      {joinedLabel && (
        <Tooltip title={new Date(joinedAt).toLocaleDateString()} arrow>
          <Stack
            direction="row"
            spacing={0.5}
            alignItems="center"
            sx={{ color: "text.secondary", minWidth: 0 }}
          >
            <CalendarBlank size={16} />
            <Typography variant="body2" sx={{ whiteSpace: "nowrap" }}>
              {joinedLabel}
            </Typography>
          </Stack>
        </Tooltip>
      )}
    </Stack>
  );
};

export default ProfileMeta;
