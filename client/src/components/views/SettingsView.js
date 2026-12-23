import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import React, { useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  User as UserIcon,
  GearSix,
  Palette as PaletteIcon,
  Lock as LockIcon,
  Database,
  Scales,
  ArrowLeft as ArrowBackRounded,
  DownloadSimple as DownloadRounded,
  SignOut as LogoutRounded,
  UserPlus,
  CaretRight,
  Buildings,
  ChartBar,
  Translate,
  Globe,
  SlidersHorizontal,
  Bell,
  ShieldCheck,
  Prohibit,
  UserGear,
  ChartLineUp,
  Code as CodeIcon,
} from "@phosphor-icons/react";
import { ref, get } from "firebase/database";
import { fetchProfile, isLoggedIn, logoutUser } from "../../helpers/authHelper";
import { ColorModeContext } from "../../helpers/colorMode";
import { useI18n } from "../../helpers/i18n";
import { useAntiBot } from "../../helpers/antiBot";
import { getAllPosts } from "../../api/posts";
import { deleteAccount } from "../../api/users";
import { getConversations, getMessages } from "../../api/messages";
import { db } from "../../firebase";
import {
  exportKeyBackup,
  importKeyBackup,
  syncMyKeys,
} from "../../helpers/e2e";
import {
  disablePush,
  enablePush,
  isPushConfigured,
  isPushEnabled,
  pushSupported,
} from "../../helpers/push";
import Navbar from "../Navbar";
import GridLayout from "../GridLayout";
import PrivacySettings from "../PrivacySettings";
import ReferralSettings from "../ReferralSettings";
import BusinessSettings from "../BusinessSettings";
import BlockedAccountsSettings from "../BlockedAccountsSettings";
import DeveloperSettings from "../DeveloperSettings";
import { getTierForUid } from "../CertifiedBadge";
import CreatorStats from "../CreatorStats";
import UserAvatar from "../UserAvatar";
import {
  TRANSLATION_LANGUAGES,
  readTranslationPrefs,
  loadTranslationLang,
  saveTranslationLang,
} from "../../helpers/translationPrefs";
import {
  SettingsHeader,
  SettingsSection,
  ChoiceButton,
  ChoiceGroup,
} from "../settings/SettingsUI";

// Every entry is an existing settings page, only grouped differently.
const CATEGORIES = [
  // Personalization
  { id: "profile", group: "personalization", icon: UserIcon },
  { id: "preferences", group: "personalization", icon: SlidersHorizontal },
  { id: "notifications", group: "personalization", icon: Bell },
  { id: "appearance", group: "personalization", icon: PaletteIcon },
  // Account & security
  { id: "account", group: "accountSecurity", icon: UserGear },
  { id: "privacy", group: "accountSecurity", icon: LockIcon },
  { id: "security", group: "accountSecurity", icon: ShieldCheck },
  { id: "data", group: "accountSecurity", icon: Database },
  // Community
  { id: "invites", group: "community", icon: UserPlus },
  { id: "blocked", group: "community", icon: Prohibit },
  // Professional
  { id: "business", group: "professional", icon: Buildings },
  { id: "stats", group: "professional", icon: ChartLineUp },
  { id: "developer", group: "professional", icon: CodeIcon },
  // Information
  { id: "legal", group: "information", icon: Scales },
];

// Sidebar groups, in display order.
const GROUPS = [
  "personalization",
  "accountSecurity",
  "community",
  "professional",
  "information",
];

// Shared building blocks (same design on every settings page).
const Section = SettingsSection;

const SettingsView = () => {
  const user = isLoggedIn();
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const { category } = useParams();
  const current = CATEGORIES.find((c) => c.id === category) || CATEGORIES[0];
  const { preference, setPreference } = useContext(ColorModeContext);
  const { t, langPref, setLangPref } = useI18n();
  const [translateDefault, setTranslateDefault] = useState(
    () => readTranslationPrefs().defaultLang
  );
  const [extraLangs, setExtraLangs] = useState(
    () => readTranslationPrefs().extraLangs
  );

  const saveTranslationPrefs = (nextDefault, nextExtra) => {
    // Saved locally and on the Firebase profile (follows the account).
    saveTranslationLang(user && user.userId, nextDefault, nextExtra);
  };

  // Load the preference stored on the profile when opening the settings.
  useEffect(() => {
    loadTranslationLang(user && user.userId).then((value) => {
      if (value) setTranslateDefault(value);
    });
  }, [user && user.userId]);

  const [motion, setMotionPref] = useState(() => {
    try {
      return localStorage.getItem("Global:motion") || "system";
    } catch (e) {
      return "system";
    }
  });

  const applyMotion = (value) => {
    try {
      localStorage.setItem("Global:motion", value);
    } catch (e) {
      // Preference will not survive a reload.
    }
    window.dispatchEvent(new Event("Global:motion-changed"));
    setMotionPref(value);
  };
  const { check: botCheck } = useAntiBot();
  // The developer program is in early access for certified accounts.
  const [canUseDeveloper, setCanUseDeveloper] = useState(false);

  useEffect(() => {
    if (!user || !user.userId) {
      setCanUseDeveloper(false);
      return undefined;
    }
    let cancelled = false;
    getTierForUid(user.userId)
      .then((tier) => {
        if (!cancelled) {
          setCanUseDeveloper(tier === "verified" || tier === "business");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user && user.userId]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [backupStatus, setBackupStatus] = useState(null);
  const importInputRef = useRef(null);
  const [pushEnabled, setPushEnabled] = useState(() => isPushEnabled());
  const [pushStatus, setPushStatus] = useState(null);

  const handleDeleteAccount = async () => {
    if (!user || deleting) return;
    setDeleting(true);
    setDeleteError("");

    // Invisible anti-bot check before a destructive action.
    const bot = await botCheck();
    if (!bot.ok) {
      setDeleting(false);
      setDeleteError(t("authError.botCheck"));
      return;
    }

    const data = await deleteAccount(user);
    setDeleting(false);

    if (data.error) {
      setDeleteError(data.error);
      return;
    }

    setConfirmDelete(false);
    logoutUser();
    navigate("/");
  };

  // Reads one of the current user's own RTDB nodes, tolerating missing data
  // or a permission error so a partial export is still produced.
  const readNode = async (path) => {
    try {
      const snap = await get(ref(db, path));
      return snap.exists() ? snap.val() : null;
    } catch (e) {
      return null;
    }
  };

  const exportData = async () => {
    if (!user || exporting) return;
    const uid = user.userId;
    setExporting(true);
    try {
      const [
        profile,
        posts,
        savedPosts,
        commentIndex,
        likeIndex,
        following,
        followers,
        chats,
        legalConsent,
      ] = await Promise.all([
        fetchProfile(uid).catch(() => null),
        getAllPosts().catch(() => []),
        readNode(`postit/savedPosts/${uid}`),
        readNode(`postit/userPostComments/${uid}`),
        readNode(`postit/userPostLikes/${uid}`),
        readNode(`postit/follows/${uid}`),
        readNode(`postit/followers/${uid}`),
        readNode(`postit/userChats/${uid}`),
        readNode(`profils/${uid}/legalConsent`),
      ]);

      // Conversations and the last messages of each chat (decrypted when the
      // local keys are available). Capped to keep the export manageable.
      let conversations = [];
      const messages = {};
      try {
        conversations = await getConversations(user);
        await Promise.all(
          conversations.slice(0, 50).map(async (conversation) => {
            try {
              messages[conversation._id] = await getMessages(
                user,
                conversation._id
              );
            } catch (e) {
              messages[conversation._id] = null;
            }
          })
        );
      } catch (e) {
        // Messaging unavailable (e.g. keys cannot be loaded): skip it.
      }

      const payload = {
        exportedAt: new Date().toISOString(),
        account: { uid, username: user.username },
        legalConsent,
        profile,
        posts: (posts || []).filter((p) => p.posterId === uid),
        savedPosts,
        commentIndex,
        likeIndex,
        following,
        followers,
        chats,
        conversations,
        messages,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Global-data-${user.username || uid}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleExportKeys = async () => {
    if (!user) return;
    try {
      const json = await exportKeyBackup(user.userId, backupPassphrase);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Global-keys-${user.username || user.userId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupStatus({
        severity: "success",
        text: t("settings.backupDownloaded"),
      });
    } catch (e) {
      setBackupStatus({
        severity: "error",
        text: e.message || t("settings.backupFailed"),
      });
    }
  };

  const handleImportKeys = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file || !user) return;
    try {
      const text = await file.text();
      const count = await importKeyBackup(
        user.userId,
        backupPassphrase,
        text
      );
      setBackupStatus({
        severity: "success",
        text: t("settings.keysRestored", { count }),
      });
    } catch (e) {
      setBackupStatus({
        severity: "error",
        text: e.message || t("settings.importFailed"),
      });
    }
  };

  const handleTogglePush = async () => {
    if (!user) return;
    setPushStatus(null);
    if (pushEnabled) {
      await disablePush(user.userId);
      setPushEnabled(false);
      setPushStatus({
        severity: "info",
        text: t("settings.pushDisabled"),
      });
    } else {
      const result = await enablePush(user.userId);
      if (result.error) {
        setPushStatus({ severity: "error", text: result.error });
      } else {
        setPushEnabled(true);
        setPushStatus({
          severity: "success",
          text: t("settings.pushEnabled"),
        });
      }
    }
  };

  const handleSyncKeys = async () => {
    if (!user) return;
    try {
      await syncMyKeys(user.userId);
      setBackupStatus({
        severity: "success",
        text: t("settings.keysSynced"),
      });
    } catch (e) {
      setBackupStatus({
        severity: "error",
        text: e.message || t("settings.keysSyncFailed"),
      });
    }
  };

  const legalLinks = [
    { to: "/privacy", label: t("settings.legalPrivacy") },
    { to: "/terms", label: t("settings.legalTerms") },
    { to: "/cookies", label: t("settings.legalCookies") },
    { to: "/legal", label: t("settings.legalNotice") },
  ];

  const content = {
    profile: (
      <Stack spacing={0}>
        <Section
          title={t("common.yourProfile")}
          description={t("settings.profileFind")}
        >
          <Stack direction="row" spacing={1.5} alignItems="center">
            <UserAvatar
              username={user ? user.username : ""}
              width={56}
              height={56}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700 }} noWrap>
                {user ? user.username : t("settings.notSignedIn")}
              </Typography>
              {user && (
                <Typography variant="body2" color="text.secondary" noWrap>
                  @{user.username}
                </Typography>
              )}
            </Box>
          </Stack>
          {user && (
            <Button
              size="small"
              component={Link}
              to={"/@" + user.username}
              sx={{ mt: 1.5 }}
            >
              {t("settings.openMyProfile")}
            </Button>
          )}
        </Section>
      </Stack>
    ),
    account: (
      <Stack spacing={0}>
        <Section
          title={t("settings.account.label")}
          description={
            user
              ? t("settings.usernameIs", { username: user.username })
              : t("settings.account.desc")
          }
        >
          <Typography variant="body2" color="text.secondary">
            {t("settings.emailPasswordUnavailable")}
          </Typography>
          <Button
            color="inherit"
            size="small"
            startIcon={<LogoutRounded size={20} />}
            sx={{ mt: 1 }}
            onClick={() => {
              logoutUser();
              navigate("/");
            }}
          >
            {t("nav.logout")}
          </Button>
        </Section>
      </Stack>
    ),
    notifications: (
      <Stack spacing={0}>
        <Section
          title={t("settings.pushTitle")}
          description={
            isPushConfigured()
              ? t("settings.pushDesc")
              : t("settings.pushNotConfigured")
          }
        >
          {pushSupported() ? (
            <Button
              size="small"
              variant={pushEnabled ? "outlined" : "contained"}
              onClick={handleTogglePush}
              disabled={!isPushConfigured()}
            >
              {pushEnabled
                ? t("settings.pushDisable")
                : t("settings.pushEnable")}
            </Button>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {t("settings.pushUnsupported")}
            </Typography>
          )}
          {pushStatus && (
            <Alert severity={pushStatus.severity} sx={{ mt: 1.25 }}>
              {pushStatus.text}
            </Alert>
          )}
        </Section>
      </Stack>
    ),
    preferences: (
      <Stack spacing={0}>
        <Section
          title={t("settings.language")}
          description={t("settings.languageDesc")}
        >
          <ChoiceGroup>
            {[
              { code: "auto", label: t("settings.language.auto") },
              { code: "en", label: "English" },
              { code: "fr", label: "Français" },
              { code: "es", label: "Español" },
              { code: "de", label: "Deutsch" },
              { code: "it", label: "Italiano" },
              { code: "pt", label: "Português" },
            ].map((option) => (
              <ChoiceButton
                key={option.code}
                selected={langPref === option.code}
                onClick={() => setLangPref(option.code)}
              >
                {option.label}
              </ChoiceButton>
            ))}
          </ChoiceGroup>
        </Section>
        <Section
          title={
            <Stack direction="row" spacing={1} alignItems="center">
              <Translate size={20} color="#1976d2" />
              <span>{t("settings.translation")}</span>
            </Stack>
          }
          description={t("settings.translationDesc")}
        >
          <Stack spacing={1}>
            <Typography variant="caption" color="text.secondary">
              {t("settings.translateLangsHelp")}
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              {[
                { code: "auto", label: t("settings.translateAuto") },
                ...TRANSLATION_LANGUAGES,
              ].map((option) => {
                const active = translateDefault === option.code;
                return (
                  <Chip
                    key={option.code}
                    label={option.label}
                    clickable
                    color={active ? "primary" : "default"}
                    variant={active ? "filled" : "outlined"}
                    onClick={() => {
                      // One language only: posts in any other language are
                      // translated into this one.
                      setTranslateDefault(option.code);
                      setExtraLangs([]);
                      saveTranslationPrefs(option.code, []);
                    }}
                    sx={{ borderRadius: 999, cornerShape: "squircle" }}
                  />
                );
              })}
            </Box>
          </Stack>
        </Section>
      </Stack>
    ),
    appearance: (
      <Stack spacing={0}>
        <Section
          title={t("settings.theme")}
          description={t("settings.themeDesc")}
        >
          <ChoiceGroup>
            {[
              { value: "light", label: t("settings.themeLight") },
              { value: "dark", label: t("settings.themeDark") },
              { value: "system", label: t("settings.themeSystem") },
            ].map((opt) => (
              <ChoiceButton
                key={opt.value}
                selected={preference === opt.value}
                onClick={() => setPreference(opt.value)}
              >
                {opt.label}
              </ChoiceButton>
            ))}
          </ChoiceGroup>
        </Section>
        <Section
          title={t("settings.motion")}
          description={t("settings.motionDesc")}
        >
          <ChoiceGroup>
            {[
              { value: "system", label: t("settings.themeSystem") },
              { value: "reduce", label: t("settings.motionReduced") },
              { value: "full", label: t("settings.motionFull") },
            ].map((option) => (
              <ChoiceButton
                key={option.value}
                selected={motion === option.value}
                onClick={() => applyMotion(option.value)}
              >
                {option.label}
              </ChoiceButton>
            ))}
          </ChoiceGroup>
        </Section>
      </Stack>
    ),
    stats: user ? (
      <CreatorStats user={user} />
    ) : (
      <Section
        title={t("settings.stats.label")}
        description={t("settings.stats.desc")}
      />
    ),
    privacy: <PrivacySettings />,
    security: (
      <Stack spacing={0}>
        <Section
          title={t("settings.backupKeys")}
          description={t("settings.backupKeysDesc")}
        >
          <TextField
            fullWidth
            size="small"
            type="password"
            label={t("settings.backupPassphrase")}
            value={backupPassphrase}
            onChange={(e) => setBackupPassphrase(e.target.value)}
            autoComplete="new-password"
            helperText={t("settings.backupPassphraseHelp")}
          />
          <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1.25 }}>
            <Button size="small" onClick={handleSyncKeys}>
              {t("settings.restoreOnDevice")}
            </Button>
            <Button
              size="small"
              onClick={handleExportKeys}
              disabled={backupPassphrase.length < 8}
            >
              {t("settings.exportKeys")}
            </Button>
            <Button
              size="small"
              onClick={() => importInputRef.current?.click()}
              disabled={!backupPassphrase}
            >
              {t("settings.importKeys")}
            </Button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={handleImportKeys}
            />
          </Stack>
          {backupStatus && (
            <Alert severity={backupStatus.severity} sx={{ mt: 1.25 }}>
              {backupStatus.text}
            </Alert>
          )}
        </Section>
      </Stack>
    ),
    blocked: <BlockedAccountsSettings />,
    developer: canUseDeveloper ? (
      <DeveloperSettings />
    ) : (
      <Section
        title={t("settings.developer.label")}
        description={t("settings.developer.desc")}
      >
        <Alert severity="info">{t("developer.locked")}</Alert>
      </Section>
    ),
    invites: <ReferralSettings />,
    business: user ? (
      <BusinessSettings user={user} />
    ) : (
      <Section
        title={t("settings.business.label")}
        description={t("settings.businessSignIn")}
      />
    ),
    data: (
      <Stack spacing={0}>
        <Section
          title={t("settings.downloadData")}
          description={t("settings.downloadDataDesc")}
        >
          <Button
            size="small"
            startIcon={<DownloadRounded size={20} />}
            onClick={exportData}
            disabled={exporting}
          >
            {exporting
              ? t("settings.preparingExport")
              : t("settings.downloadDataButton")}
          </Button>
        </Section>
        <Section
          title={t("settings.deleteAccount")}
          description={t("settings.deleteAccountDesc")}
        >
          <Button
            size="small"
            color="error"
            variant="contained"
            onClick={() => {
              setDeleteError("");
              setConfirmDelete(true);
            }}
          >
            {t("settings.deleteAccount")}
          </Button>
        </Section>
        <Section title={t("settings.yourRights")}>
          <Typography variant="body2" color="text.secondary">
            {t("settings.rightsText")}{" "}
            <a href="mailto:global.support@icloud.com">
              global.support@icloud.com
            </a>
            . {t("settings.rightsText2")}{" "}
            <Link to="/privacy">{t("settings.legalPrivacy")}</Link>.
          </Typography>
        </Section>
      </Stack>
    ),
    legal: (
      <Stack spacing={0}>
        <Card sx={{ p: 1 }}>
          {legalLinks.map((link, index) => (
            <React.Fragment key={link.to}>
              <ListItemButton
                component={Link}
                to={link.to}
                sx={{ borderRadius: 2 }}
              >
                <ListItemText primary={link.label} />
                <CaretRight size={18} />
              </ListItemButton>
              {index < legalLinks.length - 1 && <Divider />}
            </React.Fragment>
          ))}
        </Card>
        <Section
          title={t("settings.cookieNotice")}
          description={t("settings.cookieNoticeDesc")}
        >
          <Button
            size="small"
            onClick={() => {
              localStorage.removeItem("cookieConsent");
              window.location.reload();
            }}
          >
            {t("settings.resetCookieNotice")}
          </Button>
        </Section>
      </Stack>
    ),
  };

  const categoryList = (
    <List sx={{ py: 1, px: 0.5 }}>
      {GROUPS.map((group, gi) => (
        <React.Fragment key={group}>
          <Typography
            variant="overline"
            sx={{
              display: "block",
              px: 1,
              pt: gi === 0 ? 0.5 : 1.5,
              pb: 0.5,
              color: "text.secondary",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 1.2,
              lineHeight: 1.4,
            }}
          >
            {t("settings.group." + group)}
          </Typography>
          {CATEGORIES.filter(
            (cat) =>
              cat.group === group &&
              (cat.id !== "developer" || canUseDeveloper)
          ).map((cat) => {
            const Icon = cat.icon;
            const active = cat.id === current.id;
            return (
              <ListItemButton
                key={cat.id}
                component={Link}
                to={"/settings/" + cat.id}
                selected={active}
                aria-current={active ? "page" : undefined}
                sx={{
                  // Close to the left navigation items, slightly smaller.
                  px: 1.5,
                  py: 0.85,
                  minHeight: 0,
                  alignItems: "center",
                  borderRadius: 999,
                  cornerShape: "squircle",
                  mb: 0.5,
                  // Same hover / selected styles as the left navigation:
                  // white text (the icon stays Global blue).
                  color: active ? "text.primary" : "text.secondary",
                  transition:
                    "background-color 0.18s ease, color 0.18s ease",
                  "&:hover": { bgcolor: "action.hover" },
                  "&.Mui-selected": { bgcolor: "transparent" },
                  "&.Mui-selected:hover": { bgcolor: "action.hover" },
                  "&.Mui-focusVisible": {
                    outline: "none",
                    boxShadow: "inset 0 0 0 2px rgba(25,118,210,0.7)",
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 46, color: "inherit" }}>
                  <Icon size={24} weight={active ? "fill" : "regular"} />
                </ListItemIcon>
                <ListItemText
                  primary={t("settings." + cat.id + ".label")}
                  primaryTypographyProps={{
                    fontSize: 18,
                    fontWeight: active ? 700 : 500,
                    lineHeight: 1.15,
                  }}
                />
              </ListItemButton>
            );
          })}
        </React.Fragment>
      ))}
    </List>
  );

  return (
    <Container component="main">
      <Navbar hideOnLg />
      <GridLayout
        wide
        left={
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", md: "row" },
              alignItems: "flex-start",
              // No gap next to the right separator on desktop.
              gap: { xs: 2, md: 0 },
              py: 2,
              mb: 4,
            }}
          >
            {(!isMobile || !category) && (
              <Card
                sx={{
                  width: { xs: "100%", md: 300 },
                  flexShrink: 0,
                  position: { md: "sticky" },
                  top: { md: 16 },
                  // Visible so the button above can be pulled up.
                  overflow: "visible",
                }}
              >
                <Box sx={{ px: 0, pt: 0, mt: -2.5, ml: -0.5, pb: 1 }}>
                  <Button
                    startIcon={<ArrowBackRounded size={26} />}
                    component={Link}
                    to="/"
                    sx={{
                      pl: 0.75,
                      fontSize: 18,
                      fontWeight: 700,
                      textTransform: "none",
                    }}
                  >
                    {t("settings.backToGlobal")}
                  </Button>
                </Box>
                <Divider />
                <nav aria-label={t("nav.settings")}>{categoryList}</nav>
              </Card>
            )}

            {/* Separation between the options menu and the settings page */}
            {!isMobile && (
              <Divider
                orientation="vertical"
                flexItem
                sx={{
                  // Reaches the top and the bottom of the page.
                  alignSelf: "stretch",
                  minHeight: "100dvh",
                  my: -2,
                }}
              />
            )}

            {(!isMobile || category) && (
              <Box
                sx={{
                  flex: 1,
                  minWidth: 0,
                  width: "100%",
                  pl: { xs: 0, md: 2 },
                }}
              >
                <Stack direction="row" spacing={1} alignItems="flex-start">
                  {isMobile && category && (
                    <IconButton
                      onClick={() => navigate("/settings")}
                      aria-label={t("settings.backToCategories")}
                      size="small"
                      sx={{ mt: 0.25 }}
                    >
                      <ArrowBackRounded size={20} />
                    </IconButton>
                  )}
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <SettingsHeader
                      title={t("settings." + current.id + ".label")}
                      description={t("settings." + current.id + ".desc")}
                    />
                  </Box>
                </Stack>
                <Stack spacing={0}>{content[current.id]}</Stack>
              </Box>
            )}
          </Box>
        }
      />

      <Dialog
        open={confirmDelete}
        onClose={() => {
          if (!deleting) setConfirmDelete(false);
        }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          {t("settings.deleteAccountConfirm")}
        </DialogTitle>
        <DialogContent>
          {deleteError && (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {deleteError}
            </Alert>
          )}
          <Typography variant="body2" color="text.secondary">
            {t("settings.deleteAccountConfirmDesc")}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 2, py: 1.5 }}>
          <Button
            onClick={() => setConfirmDelete(false)}
            disabled={deleting}
            sx={{ textTransform: "none" }}
          >
            {t("settings.cancel")}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteAccount}
            disabled={deleting}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            {deleting
              ? t("settings.deleting")
              : t("settings.deleteAccountButton")}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default SettingsView;
