import { Typography } from "@mui/material";
import React from "react";
import ArrowBack from "@mui/icons-material/ArrowBack";
import { Link } from "react-router-dom";
import HorizontalStack from "./util/HorizontalStack";

const GoBack = () => {
  return (
    <Typography sx={{ mb: 2 }}>
      <Link to="/">
        <HorizontalStack spacing={0.5}>
          <ArrowBack />
          Go back to posts
        </HorizontalStack>
      </Link>
    </Typography>
  );
};

export default GoBack;
