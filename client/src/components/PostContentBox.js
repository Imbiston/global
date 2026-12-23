import { useTheme } from "@emotion/react";
import { autocompleteClasses, Box, Card, CardActionArea } from "@mui/material";
import React from "react";
import "react-router-dom";
import { useNavigate } from "react-router-dom";

const PostContentBox = (props) => {
  const { clickable, post, editing } = props;
  const theme = useTheme();
  const navigate = useNavigate();

  return (
    <>
      {clickable && !editing ? (
        <Box
          sx={{
            padding: theme.spacing(2),
            width: "100%",
            "&:hover": { backgroundColor: "action.hover", cursor: "pointer" },
          }}
          onClick={(e) => {
            // Never navigate when the click comes from a portal (image
            // viewer, menus): those events bubble through React even though
            // their DOM lives outside this card.
            if (e.target && e.target.closest && e.target.closest('[role="dialog"]')) {
              return;
            }
            navigate("/p/" + post._id);
          }}
        >
          {props.children}
        </Box>
      ) : (
        <Box sx={{ padding: theme.spacing(2), width: "100%" }}>
          {props.children}
        </Box>
      )}
    </>
  );
};

export default PostContentBox;
