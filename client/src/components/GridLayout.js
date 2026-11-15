import { Grid, Stack, useMediaQuery, useTheme } from "@mui/material";
import React from "react";

const GridLayout = (props) => {
  const { left, right } = props;
  const theme = useTheme();
  // The sidebar is hidden below md anyway — don't mount it at all so its
  // Firebase reads (suggested users, cert status) never run on mobile.
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={8}>
        {left}
      </Grid>
      <Grid item md={4} sx={{ display: { xs: "none", md: "block" } }}>
        {isDesktop ? right : null}
      </Grid>
    </Grid>
  );
};

export default GridLayout;
