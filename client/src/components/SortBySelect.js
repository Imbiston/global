import { FormControl, MenuItem, Select, Typography } from "@mui/material";
import React, { useState } from "react";
import HorizontalStack from "./util/HorizontalStack";
import { useI18n } from "../helpers/i18n";

const SortBySelect = ({ onSortBy, sortBy, sorts }) => {
  const { t } = useI18n();
  return (
    <HorizontalStack spacing={1}>
      <Typography
        color="text.secondary"
        variant="subtitle2"
        sx={{
          fontSize: 13,
          display: {
            xs: "none",
            sm: "block",
          },
        }}
      >
        {t("sortBy.label")}
      </Typography>
      <Select
        size="small"
        value={sorts[sortBy]}
        sx={{
          minWidth: 126,
          height: 30,
          fontSize: 13,
          "& .MuiSelect-select": { py: 0.4, fontSize: 13 },
          "& .MuiOutlinedInput-notchedOutline": { borderRadius: 2 },
        }}
        onChange={onSortBy}
      >
        {Object.keys(sorts).map((sortName, i) => (
          <MenuItem value={sorts[sortName]} key={i} sx={{ fontSize: 13 }}>
            {sorts[sortName]}
          </MenuItem>
        ))}
      </Select>
    </HorizontalStack>
  );
};

export default SortBySelect;
