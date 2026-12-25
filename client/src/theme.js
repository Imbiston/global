import { createTheme } from "@mui/material";

const buildTheme = (mode = "light") =>
  createTheme({
  shape: {
    // Base unit for `borderRadius: n` in sx: 1 = 8px, 2 = 16px.
    // 2 (16px) is the single radius used by every surface/control (Apple
    // style); circles (avatars) and capsules (buttons) keep their own shape.
    borderRadius: 8,
  },
  palette: {
    mode,
    primary: { main: "#1976d2" },
    divider:
      mode === "dark" ? "rgba(255,255,255,0.10)" : "rgba(0, 0, 0, 0.08)",
    ...(mode === "dark"
      ? {
          background: { default: "#0d1117", paper: "#0d1117" },
          text: {
            primary: "#e6e8eb",
            secondary: "rgba(230,232,235,0.65)",
          },
        }
      : {
          // A softer black: still black, but easier on the eyes.
          text: {
            primary: "#26262b",
            secondary: "rgba(38,38,43,0.62)",
          },
        }),
  },
  typography: {
    // Nunito = readable body text (posts, messages, descriptions)
    fontFamily: '"Nunito", "Montserrat", sans-serif',
    fontSize: 16, // number required by MUI; rem units used in component overrides
    htmlFontSize: 16,
    // Lexend = big titles and highlighted content
    h1: { fontFamily: '"Lexend", sans-serif', fontSize: "clamp(1.9rem, 1.5rem + 1.6vw, 2.6rem)" },
    h2: { fontFamily: '"Lexend", sans-serif', fontSize: "clamp(1.6rem, 1.3rem + 1.3vw, 2.1rem)" },
    h3: { fontFamily: '"Lexend", sans-serif', fontSize: "clamp(1.35rem, 1.15rem + 0.9vw, 1.7rem)" },
    h4: { fontFamily: '"Lexend", sans-serif', fontSize: "clamp(1.2rem, 1.05rem + 0.7vw, 1.45rem)" },
    h5: { fontFamily: '"Lexend", sans-serif', fontSize: "clamp(1.05rem, 0.98rem + 0.35vw, 1.2rem)" },
    h6: { fontFamily: '"Lexend", sans-serif', fontSize: "clamp(1rem, 0.95rem + 0.25vw, 1.1rem)" },
    subtitle1: { fontFamily: '"Lexend", sans-serif', fontSize: "1rem" },
    subtitle2: { fontFamily: '"Lexend", sans-serif', fontSize: "0.9rem" },
    body1: { fontSize: "1rem" },
    body2: { fontSize: "0.9rem" },
    caption: { fontFamily: '"Nunito", sans-serif', fontSize: "0.8rem" },
    overline: { fontFamily: '"Nunito", sans-serif', fontSize: "0.75rem" },
  },
  components: {
    MuiCard: {
      defaultProps: {
        variant: "elevation",
        elevation: 0,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          padding: theme.spacing(2),
          [theme.breakpoints.down("sm")]: {
            padding: theme.spacing(1.5),
          },
          borderRadius: 2,
          cornerShape: "squircle",
        }),
      },
    },
    MuiLink: {
      styleOverrides: {
        root: {
          color: "inherit",
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          // X-style pill buttons, sentence case, semibold
          textTransform: "none",
          fontWeight: 700,
          fontSize: "0.95rem",
          minHeight: 38,
          borderRadius: 999,
          paddingLeft: theme.spacing(2),
          paddingRight: theme.spacing(2),
        }),
        sizeSmall: {
          paddingLeft: 12,
          paddingRight: 12,
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          // size="small" icon buttons were ~34px — below the 44px touch
          // target recommended for mobile. Bump padding, keep visuals.
          "&.MuiIconButton-sizeSmall": {
            padding: 11,
          },
        },
      },
    },
    MuiSkeleton: {
      defaultProps: {
        animation: "wave",
      },
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 2,
          cornerShape: "squircle",
          backgroundColor:
            theme.palette.mode === "dark"
              ? "rgba(255,255,255,0.06)"
              : "rgba(0,0,0,0.06)",
          "&::after": {
            background:
              theme.palette.mode === "dark"
                ? "linear-gradient(90deg, transparent, rgba(255,255,255,0.05), transparent)"
                : "linear-gradient(90deg, transparent, rgba(255,255,255,0.5), transparent)",
          },
        }),
      },
    },
    MuiTextField: {
      defaultProps: {
        size: "small",
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 2,
          cornerShape: "squircle",
        },
        notchedOutline: ({ theme }) => ({
          borderColor: theme.palette.divider,
        }),
      },
    },
    MuiInputBase: {
      styleOverrides: {
        root: {
          fontSize: "1rem",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 2,
          cornerShape: "squircle",
          fontWeight: 600,
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
          minHeight: 38,
          paddingTop: 4,
          paddingBottom: 4,
          fontSize: "0.9rem",
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: {
          minHeight: 38,
        },
        indicator: {
          height: 2,
          borderRadius: 2,
          cornerShape: "squircle",
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 2,
          cornerShape: "squircle",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          borderRadius: 2,
          cornerShape: "squircle",
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: ({ theme }) => ({
          // Like the "Publier" button: moderate radius.
          borderRadius: "20px",
          cornerShape: "squircle",
          border: "1px solid",
          borderColor: theme.palette.divider,
          paddingLeft: 4,
          paddingRight: 4,
        }),
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: ({ theme }) => ({
          // Rounded item inside every small menu (three dots, right click…).
          borderRadius: 12,
          cornerShape: "squircle",
          margin: "2px 6px",
          paddingTop: 6,
          paddingBottom: 6,
          transition: "background-color 0.15s ease",
          "&:hover": { backgroundColor: theme.palette.action.hover },
          "&.Mui-selected": { backgroundColor: theme.palette.action.selected },
          "&.Mui-selected:hover": {
            backgroundColor: theme.palette.action.selected,
          },
        }),
      },
    },
    MuiMenuList: {
      styleOverrides: {
        root: { paddingTop: 4, paddingBottom: 4 },
      },
    },
    MuiPopover: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: "20px",
          cornerShape: "squircle",
          border: "1px solid",
          borderColor: theme.palette.divider,
          paddingLeft: 4,
          paddingRight: 4,
        }),
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: 2,
          cornerShape: "squircle",
          border: "1px solid",
          borderColor: theme.palette.divider,
        }),
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          // Removed default background/color so the inline sx can set them
          // per-component; keep only the squircle corner shape.
          borderRadius: 8,
          cornerShape: "squircle",
        },
      },
    },
    MuiSnackbar: {
      styleOverrides: {
        root: {
          "& .MuiPaper-root": { cornerShape: "squircle" },
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { cornerShape: "squircle" },
      },
    },
    MuiContainer: {
      defaultProps: {
        maxWidth: "xl",
      },
    },
  },
});

const theme = buildTheme("light");

export { buildTheme };
export default theme;
