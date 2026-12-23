import { Box, InputAdornment, TextField } from "@mui/material";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MagnifyingGlass as SearchIcon } from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";

// Search box pinned at the top of the right sidebar: a large, filled pill
// with the icon on the left and no visible outline.
const SidebarSearch = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const submit = (e) => {
    e.preventDefault();
    const q = search.trim();
    if (q) navigate("/search?" + new URLSearchParams({ q }));
  };

  return (
    <Box
      component="form"
      onSubmit={submit}
      sx={{
        // Pinned at the top of the right rail: it never moves by even a
        // pixel while the page (and the cards below) scrolls.
        position: "sticky",
        top: 0,
        zIndex: 20,
        // Internal padding only: the sticky box itself starts at 0, so its
        // position matches the pill's resting spot exactly.
        pt: 1,
        bgcolor: "background.default",
        // Soft fade below the pill, drawn outside the layout so the gap to
        // the next card stays identical to the gap between all cards.
        "&::after": {
          content: '""',
          position: "absolute",
          left: 0,
          right: 0,
          top: "100%",
          // Same as the Stack gap: the fade ends right at the next card.
          height: 8,
          pointerEvents: "none",
          background: (theme) =>
            `linear-gradient(to bottom, ${theme.palette.background.default}, transparent)`,
        },
      }}
    >
      <TextField
        fullWidth
        placeholder={t("search.placeholder")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        inputProps={{ "aria-label": t("search.aria") }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <Box
                component="span"
                sx={{ display: "inline-flex", color: "text.secondary" }}
              >
                <SearchIcon size={22} />
              </Box>
            </InputAdornment>
          ),
          sx: {
            height: 48,
            borderRadius: "999px",
            bgcolor: "action.hover",
            fontSize: 16,
            "& fieldset": { border: "none" },
            "&:hover fieldset": { border: "none" },
            "&.Mui-focused fieldset": { border: "none" },
          },
        }}
      />
    </Box>
  );
};

export default SidebarSearch;
