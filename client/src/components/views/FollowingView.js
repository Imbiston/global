import { Container } from "@mui/material";
import React from "react";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import FollowingList from "../FollowingList";
import Sidebar from "../Sidebar";

const FollowingView = () => {
  return (
    <Container component="main">
      <Navbar hideOnLg />
      <GridLayout left={<FollowingList />} right={<Sidebar />} />
    </Container>
  );
};

export default FollowingView;
