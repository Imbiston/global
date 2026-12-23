import React from "react";
import { Button, Container, Paper, Stack, Typography } from "@mui/material";
import { ArrowsClockwise as RefreshRounded } from "@phosphor-icons/react";
import { useI18n } from "../helpers/i18n";

// Fallback UI needs the i18n hook, so it lives in a function component while
// the boundary itself stays a class (React only supports error boundaries
// as classes).
const ErrorFallback = () => {
  const { t } = useI18n();
  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <Paper sx={{ p: 4, textAlign: "center", borderRadius: "16px" }}>
        <Stack spacing={2} alignItems="center">
          <Typography variant="h5" sx={{ fontWeight: 800 }}>
            {t("error.title")}
          </Typography>
          <Typography color="text.secondary" variant="body2">
            {t("error.description")}
          </Typography>
          <Button
            variant="contained"
            startIcon={<RefreshRounded size={20} />}
            onClick={() => window.location.reload()}
          >
            {t("error.reload")}
          </Button>
        </Stack>
      </Paper>
    </Container>
  );
};

// Catches render errors so a single broken component can't blank the
// whole app. The user keeps a way out instead of a white screen.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info);
  }

  render() {
    if (this.state.error) {
      return <ErrorFallback />;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
