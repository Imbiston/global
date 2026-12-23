import React from "react";
import { useNavigate } from "react-router-dom";
import { Lock } from "@phosphor-icons/react";
import HorizontalStack from "./util/HorizontalStack";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import FollowButton from "./FollowButton";
import { Box, Stack, Typography } from "@mui/material";
import { useI18n } from "../helpers/i18n";

const UserEntry = ({ user, allowUnfollow = false }) => {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <HorizontalStack
      justifyContent="space-between"
      key={user.username}
      onClick={() => navigate("/@" + user.username)}
      sx={{
        cursor: "pointer",
        borderRadius: 2,
        cornerShape: "squircle",
        py: 1,
        px: 1,
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      <HorizontalStack sx={{ minWidth: 0, flex: 1 }}>
        <UserAvatar width={42} height={42} username={user.username} />
        <Stack spacing={0} sx={{ minWidth: 0, flex: 1 }}>
          <HorizontalStack spacing={0.5} sx={{ minWidth: 0 }}>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                minWidth: 0,
              }}
            >
              <Box
                component="span"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  minWidth: 0,
                }}
              >
                {user.username}
              </Box>
              <CertifiedBadge
                uid={user.userId || user._id}
                username={user.username}
              />
            </Typography>
            {(user.isPrivate ||
              (user.privacy && user.privacy.privateProfile)) && (
              <Box
                sx={{ flexShrink: 0, display: "inline-flex", color: "text.secondary" }}
                title={t("common.privateProfile")}
                aria-label={t("common.privateProfile")}
              >
                <Lock size={15} />
              </Box>
            )}
          </HorizontalStack>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontSize: 13, lineHeight: 1.15, mt: "-4px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          >
            @{(user.wouaffId || "").replace(/^@/, "") || user.username}
          </Typography>
        </Stack>
      </HorizontalStack>
      <Box sx={{ flexShrink: 0, ml: 1 }}>
        <FollowButton targetUid={user.userId} size="medium" allowUnfollow={allowUnfollow} />
      </Box>
    </HorizontalStack>
  );
};

export default React.memo(UserEntry);
