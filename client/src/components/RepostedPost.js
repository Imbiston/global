import { Box, Card, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getPost } from "../api/posts";
import Markdown from "./Markdown";
import MsIcon from "./MsIcon";
import UserAvatar from "./UserAvatar";
import HorizontalStack from "./util/HorizontalStack";

// Embedded preview of the original post inside a repost.
const RepostedPost = ({ repostOf }) => {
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
      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>
        This post is no longer available
      </Typography>
    );
  }

  if (!original) {
    return (
      <Box sx={{ py: 1 }}>
        <Typography variant="body2" color="text.secondary">
          Loading repost…
        </Typography>
      </Box>
    );
  }

  return (
    <Card
      variant="outlined"
      onClick={() => navigate("/posts/" + original._id)}
      sx={{
        mt: 1,
        p: 1.5,
        cursor: "pointer",
        borderRadius: 2,
        "&:hover": { borderColor: "primary.main" },
      }}
    >
      <HorizontalStack spacing={1} sx={{ mb: 0.5 }}>
        <UserAvatar
          username={original.poster.username}
          height={24}
          width={24}
        />
        <Typography variant="subtitle2">
          {original.poster.username}
        </Typography>
        <MsIcon name="repeat" size={14} color="text.secondary" />
      </HorizontalStack>
      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
        {original.title}
      </Typography>
      <Box
        sx={{
          maxHeight: 160,
          overflow: "hidden",
          "& p": { m: 0 },
          "& img": { maxHeight: 140 },
        }}
      >
        <Markdown content={original.content} />
      </Box>
    </Card>
  );
};

export default RepostedPost;
