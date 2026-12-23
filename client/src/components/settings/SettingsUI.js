import { Box, Button, Divider, Stack, Typography } from "@mui/material";
import React from "react";

// Shared building blocks for every settings page, so they all look the same.

// Page header: a clear title and a short, discreet description.
export const SettingsHeader = ({ title, description, action }) => (
  <Stack
    direction="row"
    spacing={1.5}
    alignItems="flex-start"
    justifyContent="space-between"
    sx={{ mb: 2.5 }}
  >
    <Box sx={{ minWidth: 0 }}>
      <Typography
        variant="h5"
        sx={{
          fontFamily: '"Lexend", sans-serif',
          fontWeight: 800,
          lineHeight: 1.2,
        }}
      >
        {title}
      </Typography>
      {description && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mt: 0.5, maxWidth: 640 }}
        >
          {description}
        </Typography>
      )}
    </Box>
    {action}
  </Stack>
);

// Open section (no card): title, description, content, thin separator.
export const SettingsSection = ({
  title,
  description,
  action,
  children,
  last = false,
}) => (
  <Box
    sx={{
      py: 2.25,
      borderBottom: last ? "none" : "1px solid",
      borderColor: "divider",
    }}
  >
    <Stack
      direction="row"
      spacing={1.5}
      alignItems="flex-start"
      justifyContent="space-between"
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="subtitle1"
          sx={{ fontWeight: 800, lineHeight: 1.25 }}
        >
          {title}
        </Typography>
        {description && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mt: 0.25, maxWidth: 640 }}
          >
            {description}
          </Typography>
        )}
      </Box>
      {action}
    </Stack>
    {children && <Box sx={{ mt: 1.5 }}>{children}</Box>}
  </Box>
);

// One setting line: label + description on the left, control on the right.
export const SettingRow = ({
  title,
  description,
  control,
  last = false,
  sx,
}) => (
  <Box sx={{ py: 1.5, ...sx }}>
    <Stack
      direction="row"
      spacing={2}
      alignItems="center"
      justifyContent="space-between"
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        )}
      </Box>
      <Box sx={{ flexShrink: 0 }}>{control}</Box>
    </Stack>
    {!last && <Divider sx={{ mt: 1.5 }} />}
  </Box>
);

// Compact selectable button (languages, themes…): blue when selected.
export const ChoiceButton = ({ selected, sx, children, ...props }) => (
  <Button
    size="small"
    variant={selected ? "contained" : "outlined"}
    aria-pressed={selected}
    {...props}
    sx={{
      borderRadius: 999,
      cornerShape: "squircle",
      textTransform: "none",
      px: 1.75,
      minWidth: 0,
      fontWeight: selected ? 700 : 500,
      transition:
        "background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease",
      ...sx,
    }}
  >
    {children}
  </Button>
);

// Row of choice buttons that wraps on small screens.
export const ChoiceGroup = ({ children, sx }) => (
  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, ...sx }}>
    {children}
  </Box>
);
