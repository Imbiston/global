import {
  Box,
  Button,
  Card,
  Container,
  Divider,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Verified from "@mui/icons-material/Verified";
import Check from "@mui/icons-material/Check";
import Close from "@mui/icons-material/Close";
import Remove from "@mui/icons-material/Remove";
import Navbar from "../Navbar";
import Footer from "../Footer";
import { ref, get } from "firebase/database";
import { db } from "../../firebase";
import { isLoggedIn } from "../../helpers/authHelper";
import {
  applyForCertification,
  getCertificationRequest,
} from "../../api/users";
import {
  GOLD_REASONS,
  MIN_ACCOUNT_AGE_DAYS,
  MIN_FOLLOWERS,
  MIN_POSTS,
  getEligibilityStats,
  missingRequirements,
  validateGoldProofs,
} from "../../helpers/certRules";
import CertifiedBadge, {
  certTier,
  CERT_COLORS,
} from "../CertifiedBadge";

const features = [
  { label: "Post, like, comment, messaging", free: true, plus: true, gold: true },
  { label: "Official certification badge", free: false, plus: "badge:plus", gold: "badge:gold" },
  { label: "Badge visible on your posts, comments and messages", free: false, plus: true, gold: true },
  { label: "Your posts rank higher in the feed", free: false, plus: true, gold: true },
  { label: "Your profile is featured in suggestions", free: false, plus: true, gold: true },
  { label: "Early access to new features", free: false, plus: true, gold: true },
  { label: "Priority support from the team", free: false, plus: false, gold: true },
  { label: "Dedicated assistance & priority requests", free: false, plus: false, gold: true },
];

// Renders the actual certification badge used across the site
// (blue Verified for Plus, gold Verified for Gold) + the tier name.
const BadgePreview = ({ tier }) => (
  <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="center">
    <CertifiedBadge tier={tier === "gold" ? "verified" : "plus"} size={22} nudge={0} />
    <Typography
      variant="caption"
      sx={{
        fontWeight: 800,
        color: tier === "gold" ? "#8a6d00" : "#0b3d91",
      }}
    >
      {tier === "gold" ? "Gold" : "Plus"}
    </Typography>
  </Stack>
);

const FeatureCell = ({ value }) => {
  if (typeof value === "string" && value.startsWith("badge:")) {
    return <BadgePreview tier={value.slice(6)} />;
  }
  if (value === true)
    return <Check sx={{ color: "#00ba7c", fontSize: 22 }} />;
  return <Close sx={{ color: "#f4212e", fontSize: 20 }} />;
};

// certifications/{uid} stores tier "verified" for Gold members
const isGold = (t) => t === "gold" || t === "verified";
const normTier = (t) => (isGold(t) ? "gold" : t === "plus" ? "plus" : null);
const ColibriPlusView = () => {
  const user = isLoggedIn();
  const uid = user && (user.userId || user._id);
  const [tier, setTier] = useState(undefined); // undefined=loading
  const [request, setRequest] = useState(undefined);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState(null);
  const [elig, setElig] = useState(null); // {stats, missing}
  const [goldForm, setGoldForm] = useState(false);
  const [reason, setReason] = useState("");
  const [website, setWebsite] = useState("");
  const [linksText, setLinksText] = useState("");
  const [details, setDetails] = useState("");
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!user) {
      setTier(null);
      setRequest(null);
      return;
    }
    get(ref(db, "certifications/" + uid))
      .then((snap) => setTier(snap.exists() ? certTier(snap.val()) : null))
      .catch(() => setTier(null));
    getCertificationRequest(user).then(setRequest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Eligibility stats for non-certified members (Plus requirements)
  useEffect(() => {
    if (!user || tier === undefined || isGold(tier)) {
      setElig(null);
      return;
    }
    getEligibilityStats(uid)
      .then((stats) => setElig({ stats, missing: missingRequirements(stats) }))
      .catch(() => setElig(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, tier]);

  const memberTier = normTier(tier);
  const reqTier = request ? normTier(request.tier) : null;
  const hasPendingRequest = !!(request && request.appliedAt);
  // A pending request only counts if it targets a tier above current
  const pendingTier =
    hasPendingRequest && reqTier && reqTier !== memberTier ? reqTier : null;

  const handleApply = async (targetTier) => {
    setApplying(true);
    setApplyError(null);
    const data = await applyForCertification(user, targetTier);
    setApplying(false);
    if (data && data.success) {
      setRequest({ appliedAt: Date.now(), tier: targetTier });
    } else if (data && data.error) {
      setApplyError(data.error);
    }
  };

  const handleGoldSubmit = async () => {
    const links = linksText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const check = validateGoldProofs(reason, {
      details,
      links,
      website,
    });
    if (check.error) {
      setFormError(check.error);
      return;
    }
    setFormError(null);
    setApplying(true);
    const data = await applyForCertification(user, "gold", {
      reason,
      proofs: { details, links, website },
    });
    setApplying(false);
    if (data && data.success) {
      setRequest({ appliedAt: Date.now(), tier: "gold" });
      setGoldForm(false);
      setApplyError(null);
    } else if (data && data.error) {
      setFormError(data.error);
    }
  };

  const renderCta = () => {
    if (!user) {
      return (
        <Button
          component={RouterLink}
          to="/login"
          variant="contained"
          size="large"
          sx={{ textTransform: "none", fontWeight: 700 }}
        >
          Log in to apply
        </Button>
      );
    }
    if (tier === undefined) {
      return <Button disabled size="large">Loading…</Button>;
    }
    if (isGold(tier)) {
      return null;
    }
    if (memberTier === "plus") {
      if (pendingTier === "gold") {
        return (
          <Button
            variant="outlined"
            size="large"
            disabled
            sx={{ textTransform: "none", fontWeight: 700 }}
          >
            Gold application sent — under review
          </Button>
        );
      }
      const needWebsite = GOLD_REASONS[reason] && GOLD_REASONS[reason].requireWebsite;
      return (
        <Stack spacing={2} sx={{ width: "100%", maxWidth: 520, mx: "auto" }}>
          {!goldForm ? (
            <Button
              variant="contained"
              size="large"
              onClick={() => setGoldForm(true)}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              Continue
            </Button>
          ) : (
            <>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Colibri Gold application — proof required
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Gold is reserved for well-known public figures or certified
                organizations. Choose your reason and provide your proof.
              </Typography>
              <FormControl size="small" fullWidth>
                <InputLabel>Application reason</InputLabel>
                <Select
                  value={reason}
                  label="Application reason"
                  onChange={(e) => setReason(e.target.value)}
                >
                  {Object.entries(GOLD_REASONS).map(([key, cfg]) => (
                    <MenuItem key={key} value={key}>
                      {cfg.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {reason && GOLD_REASONS[reason] && (
                <Typography variant="caption" color="text.secondary">
                  {GOLD_REASONS[reason].hint}
                </Typography>
              )}
              {needWebsite && (
                <TextField
                  size="small"
                  label="Official website"
                  placeholder="https://…"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  fullWidth
                />
              )}
              <TextField
                size="small"
                label="Proof links (one per line or comma-separated)"
                placeholder={"https://news-article.com/…\nhttps://instagram.com/…"}
                value={linksText}
                onChange={(e) => setLinksText(e.target.value)}
                multiline
                minRows={2}
                fullWidth
              />
              <TextField
                size="small"
                label="Introduce yourself and explain your application"
                placeholder="Who you are, what you do, why you deserve Gold… (min. 20 characters)"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                multiline
                minRows={3}
                fullWidth
              />
              {formError && (
                <Typography variant="caption" color="error">
                  {formError}
                </Typography>
              )}
              <Stack direction="row" spacing={1} justifyContent="center">
                <Button
                  variant="contained"
                  disabled={applying || !reason}
                  onClick={handleGoldSubmit}
                  sx={{ textTransform: "none", fontWeight: 700 }}
                >
                  {applying ? "Sending…" : "Continue"}
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => {
                    setGoldForm(false);
                    setFormError(null);
                  }}
                  sx={{ textTransform: "none" }}
                >
                  Cancel
                </Button>
              </Stack>
            </>
          )}
        </Stack>
      );
    }
    // Free member
    if (pendingTier === "plus") {
      return (
        <Button
          variant="outlined"
          size="large"
          disabled
          sx={{ textTransform: "none", fontWeight: 700 }}
        >
          Plus application sent — under review
        </Button>
      );
    }
    const blocked = elig !== null && elig.missing.length > 0;
    return (
      <Stack spacing={1} alignItems="center">
        <Button
          variant="contained"
          size="large"
          onClick={() => handleApply("plus")}
          disabled={applying || blocked}
          sx={{ textTransform: "none", fontWeight: 700 }}
        >
          {applying ? "Sending…" : "Continue"}
        </Button>
        {blocked && (
          <Typography variant="caption" color="warning.main">
            Missing requirements: {elig.missing.join(" · ")}
          </Typography>
        )}
        {applyError && (
          <Typography variant="caption" color="error">
            {applyError}
          </Typography>
        )}
      </Stack>
    );
  };

  return (
    <Container component="main">
      <Navbar />
      <Stack spacing={3} sx={{ my: 3 }}>
        {/* Hero — same embed style as the site promos */}
        <Card sx={{ p: { xs: 2.5, sm: 3 }, backgroundColor: "primary.main" }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            alignItems="center"
            justifyContent="space-between"
          >
            <Stack
              direction="row"
              spacing={1.5}
              alignItems="center"
              sx={{ minWidth: 0 }}
            >
              <Verified sx={{ fontSize: 44, color: "#fff", flexShrink: 0 }} />
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h5"
                  sx={{
                    fontFamily: '"Unbounded", sans-serif',
                    fontWeight: 800,
                    color: "#fff",
                    lineHeight: 1.2,
                  }}
                >
                  Colibri Plus & Gold
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ color: "rgba(255,255,255,0.85)" }}
                >
                  Colibri's official certification programs
                </Typography>
              </Box>
            </Stack>
          </Stack>
        </Card>

        {/* Comparison — horizontally scrollable on small screens */}
        <Card sx={{ overflow: "hidden" }}>
          <Box sx={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <Table size="small" sx={{ minWidth: 560 }}>
            <TableHead>
              {/* Slim row above the headers: the "Plus populaire" pill sits
                  right over the Plus column */}
              <TableRow>
                <TableCell colSpan={2} sx={{ border: 0, p: 0 }} />
                <TableCell
                  align="center"
                  sx={{
                    border: 0,
                    height: 4,
                    p: 0,
                    position: "relative",
                    overflow: "visible",
                  }}
                >
                  <Box
                    component="span"
                    sx={{
                      position: "absolute",
                      left: "50%",
                      top: "100%",
                      transform: "translate(-50%, -50%)",
                      zIndex: 2,
                      display: "inline-block",
                      px: 0.9,
                      py: 0.1,
                      borderRadius: 8,
                      bgcolor: "primary.main",
                      color: "#fff",
                      fontSize: "0.5rem",
                      fontWeight: 800,
                      letterSpacing: 0.5,
                      textTransform: "uppercase",
                      whiteSpace: "nowrap",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                    }}
                  >
                    Popular
                  </Box>
                </TableCell>
                <TableCell sx={{ border: 0, p: 0 }} />
              </TableRow>
              <TableRow>
                <TableCell />
                <TableCell align="center" sx={{ minWidth: 150 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Colibri
                  </Typography>
                </TableCell>
                <TableCell
                  align="center"
                  sx={{
                    minWidth: 150,
                    pt: 2.5,
                    backgroundColor: "rgba(25,118,210,0.10)",
                    borderTop: "2px solid",
                    borderLeft: "2px solid",
                    borderRight: "2px solid",
                    borderColor: "primary.main",
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 800, color: "#0b3d91" }}>
                    Plus
                  </Typography>
                </TableCell>
                <TableCell
                  align="center"
                  sx={{ minWidth: 150, backgroundColor: "rgba(245,179,1,0.14)" }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 800, color: "#3a2c00" }}>
                    Gold
                  </Typography>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {features.map((f, fi) => (
                <TableRow key={f.label} hover>
                  <TableCell>{f.label}</TableCell>
                  <TableCell align="center">
                    <FeatureCell value={f.free} />
                  </TableCell>
                  <TableCell
                    align="center"
                    sx={{
                      backgroundColor: "rgba(25,118,210,0.06)",
                      borderLeft: "2px solid",
                      borderRight: "2px solid",
                      borderLeftColor: "primary.main",
                      borderRightColor: "primary.main",
                      ...(fi === features.length - 1
                        ? { borderBottom: "2px solid", borderBottomColor: "primary.main" }
                        : {}),
                    }}
                  >
                    <FeatureCell value={f.plus} />
                  </TableCell>
                  <TableCell align="center" sx={{ backgroundColor: "rgba(245,179,1,0.07)" }}>
                    <FeatureCell value={f.gold} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </Box>
        </Card>

        {/* Eligibility conditions */}
        <Card sx={{ p: 3 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
            <Typography variant="h6" sx={{ fontFamily: '"Unbounded", sans-serif' }}>
              Certification requirements
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            These requirements are checked when you apply and reviewed
            regularly — if they are no longer met, the badge is
            removed after a 7-day warning.
          </Typography>

          {!user ? (
            <Typography variant="body2" color="text.secondary">
              Log in to see your certification progress.
            </Typography>
          ) : tier === undefined ? (
            <Typography variant="body2" color="text.secondary">
              Loading your progress…
            </Typography>
          ) : isGold(tier) ? (
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{
                p: 1.5,
                borderRadius: 2,
                bgcolor: "rgba(0,186,124,0.08)",
              }}
            >
              <Check sx={{ color: "#00ba7c", fontSize: 20 }} />
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                Gold certification active — requirements are reviewed
                regularly by the team.
              </Typography>
            </Stack>
          ) : elig === null ? (
            <Typography variant="body2" color="text.secondary">
              Loading your progress…
            </Typography>
          ) : (
            (() => {
              const conditions = [
                {
                  label: `Account active for at least ${MIN_ACCOUNT_AGE_DAYS} days`,
                  ok: elig.stats.accountAgeDays >= MIN_ACCOUNT_AGE_DAYS,
                  value: `${elig.stats.accountAgeDays}d`,
                },
                {
                  label: `At least ${MIN_FOLLOWERS} followers`,
                  ok: elig.stats.followers >= MIN_FOLLOWERS,
                  value: `${elig.stats.followers} followers`,
                },
                {
                  label: `At least ${MIN_POSTS} posts`,
                  ok: elig.stats.posts >= MIN_POSTS,
                  value: `${elig.stats.posts} posts`,
                },
              ];
              const done = conditions.filter((c) => c.ok).length;
              const allDone = done === conditions.length;
              return (
                <Stack spacing={1.5}>
                  <Stack spacing={0.75}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {allDone
                          ? memberTier === "plus"
                            ? "Requirements met — your Plus badge is maintained."
                            : "You are eligible — you can apply!"
                          : `${done} of ${conditions.length} requirements met`}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 800, color: allDone ? "#00ba7c" : "primary.main" }}
                      >
                        {done}/{conditions.length}
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={(done / conditions.length) * 100}
                      sx={{
                        height: 8,
                        borderRadius: 4,
                        bgcolor: "action.hover",
                        "& .MuiLinearProgress-bar": {
                          borderRadius: 4,
                          bgcolor: allDone ? "#00ba7c" : "primary.main",
                        },
                      }}
                    />
                  </Stack>
                  {conditions.map((c) => (
                    <Stack
                      key={c.label}
                      direction="row"
                      spacing={1.25}
                      alignItems="center"
                      sx={{
                        p: 1,
                        borderRadius: 2,
                        bgcolor: c.ok
                          ? "rgba(0,186,124,0.08)"
                          : "rgba(0,0,0,0.03)",
                        opacity: c.ok ? 1 : 0.75,
                      }}
                    >
                      <Box
                        sx={{
                          width: 28,
                          height: 28,
                          borderRadius: "50%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          bgcolor: c.ok ? "#00ba7c" : "#bdbdbd",
                          color: "#fff",
                        }}
                      >
                        {c.ok ? (
                          <Check sx={{ fontSize: 16 }} />
                        ) : (
                          <Remove sx={{ fontSize: 16 }} />
                        )}
                      </Box>
                      <Typography
                        variant="body2"
                        sx={{
                          flex: 1,
                          color: c.ok ? "text.primary" : "text.secondary",
                        }}
                      >
                        {c.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          fontWeight: 800,
                          color: c.ok ? "#00ba7c" : "text.disabled",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {c.value}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              );
            })()
          )}
          {!isGold(tier) && (
            <Box sx={{ mt: 2.5 }}>{renderCta()}</Box>
          )}
        </Card>
      </Stack>
      <Divider sx={{ my: 3 }} />
      <Footer />
    </Container>
  );
};

export default ColibriPlusView;
