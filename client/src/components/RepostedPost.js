import { Box, Card, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Moment from "react-moment";
import { getPost } from "../api/posts";
import { useI18n } from "../helpers/i18n";
import Markdown from "./Markdown";
import CertifiedBadge from "./CertifiedBadge";
import UserAvatar from "./UserAvatar";

// Embedded preview of the original post inside a quote/repost: same
// information as a post (avatar, pseudo, badges, date, text, image) in a
// small rectangle, without any footer.
const RepostedPost = ({ repostOf }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [original, setOriginal] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getPost(repostOf && repostOf.postId).then((data) => {
      if (cancelled) return;
      if (data && data._id) setOriginal(data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [repostOf && repostOf.postId]);

  if (failed || !repostOf) {
    return (
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ fontStyle: "italic" }}
      >
        {t("reposted.unavailable")}
      </Typography>
    );
  }

  if (!original) {
    return (
      <Box sx={{ py: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {t("reposted.loading")}
        </Typography>
      </Box>
    );
  }

  return (
    <Card
      variant="outlined"
      onClick={() => navigate("/p/" + original._id)}
      sx={{
        mt: 1,
        p: 1.5,
        cursor: "pointer",
        borderRadius: 2,
        cornerShape: "squircle",
        bgcolor: "background.paper",
        "&:hover": { borderColor: "primary.main" },
      }}
    >
      {/* Author, badges and date, like a real post */}
      <Stack
        direction="row"
        spacing={1}
        alignItems="center"
        sx={{ mb: 0.75, minWidth: 0 }}
      >
        <UserAvatar
          username={original.poster.username}
          width={36}
          height={36}
        />
        <Box sx={{ minWidth: 0 }}>
          <Stack
            direction="row"
            spacing={0.5}
            alignItems="center"
            sx={{ minWidth: 0 }}
          >
            <Typography
              variant="subtitle2"
              noWrap
              sx={{ fontWeight: 800, minWidth: 0 }}
            >
              {original.poster.username}
            </Typography>
            <CertifiedBadge
              uid={original.poster.userId}
              username={original.poster.username}
            />
          </Stack>
          <Typography
            variant="caption"
            color="text.secondary"
            noWrap
            sx={{ display: "block" }}
          >
            @{original.poster.username}
            {original.createdAt ? (
              <>
                {" · "}
                <Moment fromNow>{original.createdAt}</Moment>
              </>
            ) : null}
          </Typography>
        </Box>
      </Stack>

      {/* Post content, images included */}
      <Box
        sx={{
          maxHeight: 320,
          overflow: "hidden",
          "& p": { m: 0 },
          "& .markdown": { fontSize: 15.5 },
        }}
      >
        <Markdown content={original.content} postId={original._id} />
      </Box>
    </Card>
  );
};

export default RepostedPost;
