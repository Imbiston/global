import { Card, Container, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { searchUsers } from "../../api/users";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import PostBrowser from "../PostBrowser";
import Sidebar from "../Sidebar";
import UserEntry from "../UserEntry";

const SearchView = () => {
  const [search] = useSearchParams();
  const query = search.get("search") || "";
  const [users, setUsers] = useState([]);

  useEffect(() => {
    let cancelled = false;
    searchUsers(query).then((results) => {
      if (!cancelled) setUsers(results);
    });
    return () => {
      cancelled = true;
    };
  }, [query]);

  return (
    <Container component="main">
      <Navbar />
      <GridLayout
        left={
          <Stack spacing={2}>
            {query && users.length > 0 && (
              <Card>
                <Stack spacing={1}>
                  <Typography variant="h6">Users</Typography>
                  {users.map((user) => (
                    <UserEntry user={user} key={user.username} />
                  ))}
                </Stack>
              </Card>
            )}
            <PostBrowser createPost contentType="posts" />
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default SearchView;
