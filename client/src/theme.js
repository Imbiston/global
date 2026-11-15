import { createTheme } from "@mui/material";

const theme = createTheme({
  typography: {
    // Montserrat = primary readable text (posts, messages, body content)
    fontFamily: '"Montserrat", sans-serif',
    // Unbounded = big page titles only (h5/h6 stay readable for post titles)
    h1: { fontFamily: '"Unbounded", sans-serif' },
    h2: { fontFamily: '"Unbounded", sans-serif' },
    h3: { fontFamily: '"Unbounded", sans-serif' },
    h4: { fontFamily: '"Unbounded", sans-serif' },
    // Rubik = secondary text
    subtitle1: { fontFamily: '"Rubik", sans-serif' },
    subtitle2: { fontFamily: '"Rubik", sans-serif' },
    caption: { fontFamily: '"Rubik", sans-serif' },
    overline: { fontFamily: '"Rubik", sans-serif' },
  },
  components: {
    MuiCard: {
      defaultProps: {
        variant: "outlined",
      },
      styleOverrides: {
        root: ({ ownerState, theme }) => ({
          ...{
            padding: theme.spacing(2),
            [theme.breakpoints.down("sm")]: {
              padding: theme.spacing(1.5),
            },
            borderWidth: "1.5px",
          },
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
    MuiIconButton: {
      styleOverrides: {
        root: {
          // size="small" icon buttons were ~34px — below the 44px touch
          // target recommended for mobile. Bump padding, keep visuals.
          "&.MuiIconButton-sizeSmall": {
            padding: 10,
          },
        },
      },
    },
    MuiContainer: {
      defaultProps: {
        maxWidth: "md",
      },
    },
  },
});

export default theme;
