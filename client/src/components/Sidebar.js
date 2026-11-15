import { Stack } from "@mui/material";
import React from "react";
import CertificationPromo from "./CertificationPromo";
import FindUsers from "./FindUsers";
import Footer from "./Footer";

const Sidebar = () => {
  return (
    <Stack spacing={2}>
      <CertificationPromo />
      <FindUsers />
      <Footer />
    </Stack>
  );
};

export default Sidebar;
