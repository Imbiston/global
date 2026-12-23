import { Box, Stack, Typography } from "@mui/material";
import React from "react";
import HorizontalStack from "./util/HorizontalStack";
import Moment from "react-moment";
import UserAvatar from "./UserAvatar";
import CertifiedBadge from "./CertifiedBadge";
import { Link } from "react-router-dom";

const ContentDetails = ({
  username,
  userId,
  createdAt,
  edited,
  preview,
  inlineHandle,
  metaExtra,
}) => {

  return (
    <HorizontalStack spacing={1} alignItems="flex-start" sx={{ minWidth: 0 }}>
      <Box
        component={Link}
        to={"/@" + username}
        className="avatar-link"
        onClick={(e) => e.stopPropagation()}
        aria-label={"View " + username + "'s profile"}
        sx={{ display: "inline-flex", lineHeight: 0, flexShrink: 0, mt: 0.5 }}
      >
        <UserAvatar width={46} height={46} username={username} />
      </Box>
      <Stack spacing={0} sx={{ minWidth: 0, flex: 1 }}>
        <HorizontalStack
          spacing={0.5}
          sx={{ minWidth: 0, flexWrap: "wrap", alignItems: "center" }}
        >
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 700,
              fontSize: 18.5,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              minWidth: 0,
            }}
          >
            <Link
              style={{ color: "inherit" }}
              onClick={(e) => {
                e.stopPropagation();
              }}
              to={"/@" + username}
            >
              {username}
            </Link>
            <CertifiedBadge uid={userId} username={username} />
          </Typography>
          {inlineHandle && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{
              fontSize: 14.5,
              whiteSpace: "nowrap",
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            @{username}
          </Typography>
          )}
          {!preview && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                fontSize: 13,
                whiteSpace: "nowrap",
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                flexShrink: 1,
              }}
            >
              · <Moment fromNow>{createdAt}</Moment> {edited && <>(Edited)</>}
            </Typography>
          )}
          {metaExtra}
        </HorizontalStack>
        {!inlineHandle && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{
              fontSize: 14.5,
              fontWeight: 500,
              lineHeight: 1.15,
              mt: "-3px",
            }}
          >
            @{username}
          </Typography>
        )}
      </Stack>
    </HorizontalStack>
  );
};

export default ContentDetails;
