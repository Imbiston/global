import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import React from "react";

const ProfileFieldsEditor = ({ user, handleSubmit }) => {
  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ width: "100%" }}>
      <Stack spacing={1}>
        <TextField
          fullWidth
          margin="normal"
          name="username"
          label="Username"
          defaultValue={user.username}
          sx={{ backgroundColor: "white" }}
        />
        <TextField
          fullWidth
          margin="normal"
          name="avatarUrl"
          label="Avatar URL"
          defaultValue={user.avatarUrl || ""}
          helperText="Direct image link (https://...)"
          sx={{ backgroundColor: "white" }}
        />
        <TextField
          fullWidth
          margin="normal"
          name="interests"
          label="Interests"
          defaultValue={user.interests || ""}
          helperText="Topics you like, separated by commas"
          inputProps={{ maxLength: 250 }}
          sx={{ backgroundColor: "white" }}
        />
        <Button type="submit" variant="outlined" sx={{ mt: 1 }}>
          Update profile
        </Button>
      </Stack>
    </Box>
  );
};

export default ProfileFieldsEditor;
