import { IconButton, Stack, Typography, useTheme } from "@mui/material";
import React, { useState } from "react";
import MsIcon from "./MsIcon";
import { useNavigate } from "react-router-dom";
import { isLoggedIn } from "../helpers/authHelper";

const LikeBox = (props) => {
  const { likeCount, liked, pending, onLike } = props;
  const theme = useTheme();
  const [animKey, setAnimKey] = useState(0);

  const navigate = useNavigate();

  const handleLike = (e) => {
    e.stopPropagation();
    if (pending) return;
    if (isLoggedIn()) {
      setAnimKey((k) => k + 1);
      onLike(!liked);
    } else {
      navigate("/login");
    }
  };

  return (
    <Stack alignItems="center">
      <IconButton
        sx={{ padding: 0.5 }}
        disabled={pending}
        onClick={handleLike}
        aria-label={liked ? "Unlike post" : "Like post"}
        aria-pressed={liked}
      >
        <span
          className={animKey > 0 ? "like-icon like-icon-anim" : "like-icon"}
          key={animKey}
        >
          <MsIcon
            name="thumb_up"
            fill={liked}
            color={liked ? theme.palette.primary.main : undefined}
          />
        </span>
      </IconButton>
      <Typography>{likeCount}</Typography>
    </Stack>
  );
};

export default LikeBox;
