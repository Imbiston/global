import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Card,
  Chip,
  Container,
  Divider,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  SealCheck as Verified,
  Check,
  Minus as Remove,
  CalendarBlank,
  Users,
  Article,
  PaperPlaneTilt,
  ShieldCheck,
  Buildings,
  CaretDown,
} from "@phosphor-icons/react";
import Navbar from "../Navbar";
import Footer from "../Footer";
import GridLayout from "../GridLayout";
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
import { useI18n } from "../../helpers/i18n";

// Renders the actual certification badge used across the site
// (blue Verified for Plus, gold Verified for Gold) + the tier name.
const BadgePreview = ({ tier }) => (
  <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="center">
    <CertifiedBadge tier={tier === "gold" ? "business" : "plus"} size={22} />
    <Typography
      variant="caption"
      sx={{
        fontWeight: 800,
        color: tier === "gold" ? "#8a6d00" : "#1565c0",
      }}
    >
      {tier === "gold" ? "Business" : "Plus"}
    </Typography>
  </Stack>
);

// Compact plan card: badge preview + only the key benefits.
const PlanCard = ({
  title,
  color,
  badgeTier,
  subtitle,
  benefits,
  note,
  popularLabel,
}) => (
  <Card
    sx={{
      flex: 1,
      minWidth: 0,
      p: 2.5,
      display: "flex",
      border: "1px solid",
      borderColor: "divider",
      borderTop: "3px solid",
      borderTopColor: color,
    }}
  >
    <Stack spacing={1.5} sx={{ width: "100%" }}>
      <Stack
        direction="row"
        spacing={1}
        alignItems="center"
        justifyContent="space-between"
      >
        <Typography
          variant="h6"
          sx={{
            fontWeight: 800,
            fontFamily: '"Lexend", sans-serif',
            color,
          }}
        >
          {title}
        </Typography>
        {popularLabel && (
          <Chip
            size="small"
            label={popularLabel}
            sx={{
              height: 20,
              fontSize: 11,
              fontWeight: 800,
              bgcolor: color,
              color: "#fff",
            }}
          />
        )}
      </Stack>

      <BadgePreview tier={badgeTier} />

      {subtitle && (
        <Typography variant="body2" color="text.secondary">
          {subtitle}
        </Typography>
      )}

      <Stack spacing={0.75}>
        {benefits.map((label) => (
          <Stack
            key={label}
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{ minWidth: 0 }}
          >
            <Check size={18} color={color} style={{ flexShrink: 0 }} />
            <Typography variant="body2" sx={{ minWidth: 0 }}>
              {label}
            </Typography>
          </Stack>
        ))}
      </Stack>

      {note && (
        <Typography variant="caption" color="text.secondary" sx={{ mt: "auto" }}>
          {note}
        </Typography>
      )}
    </Stack>
  </Card>
);

// certifications/{uid} stores tier "verified" for Gold members
const isGold = (t) => t === "gold" || t === "verified";
const normTier = (t) => (isGold(t) ? "gold" : t === "plus" ? "plus" : null);
// One certification condition: icon, label, real value, progress bar.
const ConditionRow = ({ icon, label, hint, ok, value, progress }) => (
  <Box
    sx={{
      p: 1.5,
      borderRadius: 2,
      cornerShape: "squircle",
      border: "1px solid",
      borderColor: ok ? "rgba(46,125,50,0.35)" : "divider",
      bgcolor: ok ? "rgba(46,125,50,0.08)" : "action.hover",
    }}
  >
    <Stack direction="row" spacing={1.25} alignItems="center">
      <Box
        sx={{
          width: 32,
          height: 32,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          bgcolor: ok ? "#2e7d32" : "text.disabled",
          color: "#fff",
        }}
      >
        {ok ? <Check size={18} /> : icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {label}
        </Typography>
        {hint && (
          <Typography variant="caption" color="text.secondary">
            {hint}
          </Typography>
        )}
        {typeof progress === "number" && (
          <LinearProgress
            variant="determinate"
            value={Math.max(0, Math.min(100, progress))}
            sx={{
              mt: 0.75,
              height: 6,
              borderRadius: 3,
              bgcolor: "action.selected",
              "& .MuiLinearProgress-bar": {
                borderRadius: 3,
                bgcolor: ok ? "#2e7d32" : "primary.main",
              },
            }}
          />
        )}
      </Box>
      <Typography
        variant="caption"
        sx={{
          fontWeight: 800,
          whiteSpace: "nowrap",
          color: ok ? "#2e7d32" : "text.secondary",
        }}
      >
        {value}
      </Typography>
    </Stack>
  </Box>
);

const GlobalPlusView = () => {
  const { t } = useI18n();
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
          {t("plus.loginToApply")}
        </Button>
      );
    }
    if (tier === undefined) {
      return <Button disabled size="large">{t("plus.loading")}</Button>;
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
            {t("plus.businessPending")}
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
              {t("plus.continue")}
            </Button>
          ) : (
            <>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {t("plus.businessFormTitle")}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t("plus.businessFormDesc")}
              </Typography>
              <FormControl size="small" fullWidth>
                <InputLabel>{t("plus.applicationReason")}</InputLabel>
                <Select
                  value={reason}
                  label={t("plus.applicationReason")}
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
                  label={t("plus.officialWebsite")}
                  placeholder="https://…"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  fullWidth
                />
              )}
              <TextField
                size="small"
                label={t("plus.proofLinks")}
                placeholder={"https://news-article.com/…\nhttps://instagram.com/…"}
                value={linksText}
                onChange={(e) => setLinksText(e.target.value)}
                multiline
                minRows={2}
                fullWidth
              />
              <TextField
                size="small"
                label={t("plus.introduceYourself")}
                placeholder={t("plus.introducePlaceholder")}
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
                  {applying ? t("plus.sending") : t("plus.continue")}
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => {
                    setGoldForm(false);
                    setFormError(null);
                  }}
                  sx={{ textTransform: "none" }}
                >
                  {t("plus.cancel")}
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
          {t("plus.plusPending")}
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
          disabled={applying || blocked || elig === null}
          sx={{
            textTransform: "none",
            fontWeight: 700,
            borderRadius: 999,
            px: 3,
          }}
        >
          {applying
            ? t("plus.sending")
            : blocked
            ? t("plus.continue")
            : t("plus.applyNow")}
        </Button>
        {blocked && (
          <Typography variant="caption" color="warning.main">
            {t("plus.missingRequirements", {
              list: elig.missing.join(" · "),
            })}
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
      <Navbar hideOnLg />
      <GridLayout
        left={
          <Stack spacing={2} sx={{ pb: 3 }}>
            {/* Hero — same embed style as the site promos */}
        <Card
          sx={{
            p: { xs: 2.5, sm: 3.5 },
            border: "none",
            color: "#fff",
            background: "linear-gradient(135deg, #1976d2 0%, #0d47a1 100%)",
          }}
        >
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            alignItems={{ xs: "flex-start", sm: "center" }}
            justifyContent="space-between"
          >
            <Stack
              direction="row"
              spacing={2}
              alignItems="center"
              sx={{ minWidth: 0 }}
            >
              <Box
                sx={{
                  width: { xs: 52, sm: 64 },
                  height: { xs: 52, sm: 64 },
                  borderRadius: "20px",
                  cornerShape: "squircle",
                  bgcolor: "rgba(255,255,255,0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Verified
                  size={34}
                  color="#fff"
                  weight="fill"
                  style={{ flexShrink: 0 }}
                />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h4"
                  sx={{
                    fontFamily: '"Lexend", sans-serif',
                    fontWeight: 800,
                    color: "#fff",
                    lineHeight: 1.15,
                    fontSize: { xs: 26, sm: 32 },
                  }}
                >
                  {t("nav.plus")}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ color: "rgba(255,255,255,0.85)" }}
                >
                  {t("plus.heroSubtitle")}
                </Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
              <Chip
                size="small"
                label="Plus"
                sx={{
                  bgcolor: "rgba(255,255,255,0.18)",
                  color: "#fff",
                  fontWeight: 800,
                }}
              />
              <Chip
                size="small"
                label="Business"
                sx={{
                  bgcolor: "rgba(245,197,24,0.25)",
                  color: "#fff",
                  fontWeight: 800,
                }}
              />
            </Stack>
          </Stack>
        </Card>

        {/* Plans — only the key benefits, no comparison table */}
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          alignItems="stretch"
        >
          <PlanCard
            title="Plus"
            color="#1976d2"
            badgeTier="plus"
            subtitle={t("plus.planPlusDesc")}
            popularLabel={t("plus.popular")}
            benefits={[
              t("plus.feature.badgeVisible"),
              t("plus.feature.rank"),
              t("plus.feature.featured"),
              t("plus.feature.earlyAccess"),
            ]}
          />
          <PlanCard
            title="Business"
            color="#8a6d00"
            badgeTier="gold"
            subtitle={t("plus.planBusinessDesc")}
            benefits={[
              t("plus.feature.prioritySupport"),
              t("plus.feature.dedicatedAssistance"),
            ]}
            note={t("plus.everythingInPlus")}
          />
        </Stack>

                {/* Certification conditions */}
        <Card sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            justifyContent="space-between"
            sx={{ mb: 0.5, flexWrap: "wrap", rowGap: 1 }}
          >
            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
              <Typography
                variant="h6"
                sx={{ fontFamily: '"Lexend", sans-serif', fontWeight: 800 }}
              >
                {t("plus.requirementsTitle")}
              </Typography>
              <Chip
                size="small"
                color="success"
                variant="outlined"
                label={t("plus.free")}
                sx={{ fontWeight: 800 }}
              />
            </Stack>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 0.5 }}>
              {user && tier !== undefined && (
                <Chip
                  size="small"
                  label={
                    memberTier === "gold"
                      ? "Business"
                      : memberTier === "plus"
                      ? "Plus"
                      : t("plus.planFree")
                  }
                  sx={{
                    fontWeight: 800,
                    bgcolor:
                      memberTier === "gold" ? "rgba(245,197,24,0.18)" : undefined,
                  }}
                />
              )}
              {pendingTier && (
                <Chip
                  size="small"
                  color="warning"
                  variant="outlined"
                  label={t("plus.pendingChip")}
                  sx={{ fontWeight: 800 }}
                />
              )}
            </Stack>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t("plus.requirementsDesc")}
          </Typography>

          {!user ? (
            <Typography variant="body2" color="text.secondary">
              {t("plus.loginProgress")}
            </Typography>
          ) : tier === undefined ? (
            <Typography variant="body2" color="text.secondary">
              {t("plus.loadingProgress")}
            </Typography>
          ) : isGold(tier) ? (
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{
                p: 1.5,
                borderRadius: 2,
                cornerShape: "squircle",
                bgcolor: "rgba(0,186,124,0.08)",
              }}
            >
              <Check size={20} color="#2e7d32" />
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {t("plus.businessActive")}
              </Typography>
            </Stack>
          ) : elig === null ? (
            <Typography variant="body2" color="text.secondary">
              {t("plus.loadingProgress")}
            </Typography>
          ) : (
            (() => {
              const conditions = [
                {
                  key: "age",
                  icon: <CalendarBlank size={16} />,
                  label: t("plus.condition.accountAge", {
                    days: MIN_ACCOUNT_AGE_DAYS,
                  }),
                  hint: t("plus.condition.accountAgeHint"),
                  ok: elig.stats.accountAgeDays >= MIN_ACCOUNT_AGE_DAYS,
                  value: `${elig.stats.accountAgeDays}/${MIN_ACCOUNT_AGE_DAYS}j`,
                  progress:
                    (elig.stats.accountAgeDays / MIN_ACCOUNT_AGE_DAYS) * 100,
                },
                {
                  key: "followers",
                  icon: <Users size={16} />,
                  label: t("plus.condition.followers", { count: MIN_FOLLOWERS }),
                  hint: t("plus.condition.followersHint"),
                  ok: elig.stats.followers >= MIN_FOLLOWERS,
                  value: `${elig.stats.followers}/${MIN_FOLLOWERS}`,
                  progress: (elig.stats.followers / MIN_FOLLOWERS) * 100,
                },
                {
                  key: "posts",
                  icon: <Article size={16} />,
                  label: t("plus.condition.posts", { count: MIN_POSTS }),
                  hint: t("plus.condition.postsHint"),
                  ok: elig.stats.posts >= MIN_POSTS,
                  value: `${elig.stats.posts}/${MIN_POSTS}`,
                  progress: (elig.stats.posts / MIN_POSTS) * 100,
                },
              ];
              const done = conditions.filter((c) => c.ok).length;
              const allDone = done === conditions.length;
              return (
                <Stack spacing={1.5}>
                  <Box>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: 0.5 }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {allDone
                          ? memberTier === "plus"
                            ? t("plus.status.maintained")
                            : t("plus.status.eligible")
                          : t("plus.status.progress", {
                              done,
                              total: conditions.length,
                            })}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          fontWeight: 800,
                          color: allDone ? "#2e7d32" : "primary.main",
                        }}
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
                        bgcolor: "action.selected",
                        "& .MuiLinearProgress-bar": {
                          borderRadius: 4,
                          bgcolor: allDone ? "#2e7d32" : "primary.main",
                        },
                      }}
                    />
                  </Box>
                  {conditions.map((condition) => (
                    <ConditionRow key={condition.key} {...condition} />
                  ))}
                </Stack>
              );
            })()
          )}
          {!isGold(tier) && <Box sx={{ mt: 2.5 }}>{renderCta()}</Box>}
        </Card>

        {/* How to get certified */}
        <Card sx={{ p: { xs: 2, sm: 3 } }}>
          <Typography
            variant="h6"
            sx={{ fontFamily: '"Lexend", sans-serif', fontWeight: 800, mb: 2 }}
          >
            {t("plus.stepsTitle")}
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            {[
              {
                n: 1,
                title: t("plus.step1Title"),
                desc: t("plus.step1Desc"),
              },
              {
                n: 2,
                title: t("plus.step2Title"),
                desc: t("plus.step2Desc"),
              },
              {
                n: 3,
                title: t("plus.step3Title"),
                desc: t("plus.step3Desc"),
              },
            ].map((step) => (
              <Stack
                key={step.n}
                direction="row"
                spacing={1.5}
                sx={{ flex: 1, minWidth: 0 }}
              >
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    bgcolor: "primary.main",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    fontWeight: 800,
                  }}
                >
                  {step.n}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    {step.title}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {step.desc}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
        </Card>

        {/* Business presentation */}
        <Card
          sx={{
            p: { xs: 2, sm: 3 },
            borderTop: "3px solid",
            borderTopColor: "#d4a017",
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            <Buildings size={22} color="#d4a017" />
            <Typography
              variant="h6"
              sx={{ fontFamily: '"Lexend", sans-serif', fontWeight: 800 }}
            >
              Global Business
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {t("plus.businessWhoDesc")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t("plus.businessHowDesc")}
          </Typography>
          <Button
            variant="contained"
            disabled={memberTier !== "plus" || isGold(tier)}
            onClick={() => setGoldForm(true)}
            sx={{
              mt: 2,
              borderRadius: 999,
              textTransform: "none",
              fontWeight: 700,
              bgcolor: "#b8860b",
              "&:hover": { bgcolor: "#8a6d00" },
            }}
          >
            {t("plus.businessApply")}
          </Button>
          {memberTier !== "plus" && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mt: 0.75 }}
            >
              {t("plus.businessPlusOnly")}
            </Typography>
          )}
        </Card>

        {/* FAQ */}
        <Card sx={{ p: { xs: 2, sm: 3 } }}>
          <Typography
            variant="h6"
            sx={{ fontFamily: '"Lexend", sans-serif', fontWeight: 800, mb: 1 }}
          >
            {t("plus.faqTitle")}
          </Typography>
          {[1, 2, 3, 4, 5].map((n, index, list) => (
            <Accordion
              key={n}
              disableGutters
              elevation={0}
              sx={{
                bgcolor: "transparent",
                "&:before": { display: "none" },
                borderBottom: index < list.length - 1 ? "1px solid" : "none",
                borderColor: "divider",
              }}
            >
              <AccordionSummary
                expandIcon={<CaretDown size={18} />}
                sx={{ px: 0 }}
              >
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {t("plus.faq.q" + n)}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 0, pt: 0 }}>
                <Typography variant="body2" color="text.secondary">
                  {t("plus.faq.a" + n)}
                </Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </Card>
        <Divider sx={{ my: 1 }} />
        <Footer />
          </Stack>
        }
        wide
      />
    </Container>
  );
};

export default GlobalPlusView;
