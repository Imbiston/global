import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Container,
  Divider,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Typography,
} from "@mui/material";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Eye,
  MagicWand,
  UserCircle,
  Users,
} from "@phosphor-icons/react";
import { ref, update } from "firebase/database";
import { db } from "../../firebase";
import {
  fetchProfile,
  isLoggedIn,
  loginUser,
  profileToUser,
} from "../../helpers/authHelper";
import { getRecommendedUsers, isPseudoAvailable, updateUser } from "../../api/users";
import { getAllPosts } from "../../api/posts";
import {
  cleanIdentifierInput,
  isValidIdentifier,
} from "../../helpers/identifier";
import { useI18n } from "../../helpers/i18n";
import IdentifierField from "../IdentifierField";
import UserAvatar from "../UserAvatar";
import FollowButton from "../FollowButton";
import ProfileEditDialog from "../ProfileEditDialog";
import AuthBrandPanel from "../AuthBrandPanel";

// Topics always proposed, completed with the site's trending hashtags.
const BASE_TOPICS = [
  "musique",
  "tech",
  "sport",
  "art",
  "gaming",
  "cinema",
  "cuisine",
  "voyage",
  "science",
  "memes",
  "actu",
  "etudes",
];

const ONBOARDED_KEY = "Global:onboarded";

// Post-signup setup: profile (avatar, bio…), interests used by the
// recommendation algorithm, then accounts to follow based on those interests.
const SetupView = ({ demo = false }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const user = isLoggedIn();
  const uid = user && user.userId;

  const [step, setStep] = useState(0);
  const [profileUser, setProfileUser] = useState(null);
  const [bio, setBio] = useState("");
  const [pseudo, setPseudo] = useState("");
  const [identifierTaken, setIdentifierTaken] = useState(false);
  const [identifierError, setIdentifierError] = useState("");
  const [shakeSignal, setShakeSignal] = useState(0);
  const [savingPseudo, setSavingPseudo] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allPosts, setAllPosts] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    // The preview works without an account: only the profile step needs one.
    if (uid) {
      fetchProfile(uid).then((p) => {
        if (!p) return;
        const u = profileToUser(uid, p);
        setProfileUser(u);
        setPseudo(u.username || "");
        setBio(p.bio || "");
        const stored = String(p.interests || "");
        if (stored) setSelected(stored.split(",").filter(Boolean));
      });
    }
    getAllPosts()
      .then((list) => setAllPosts(list || []))
      .catch(() => {});
    getRecommendedUsers()
      .then((list) => setRecommended(list || []))
      .catch(() => {});
  }, [uid]);

  const topics = useMemo(() => {
    const counts = {};
    allPosts.forEach((p) => {
      (String(p.content || "").match(/#[\p{L}\p{N}_]+/gu) || []).forEach(
        (tag) => {
          const key = tag.slice(1).toLowerCase();
          if (key.length > 1) counts[key] = (counts[key] || 0) + 1;
        }
      );
    });
    const trending = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 24)
      .map(([key]) => key);
    return [...new Set([...BASE_TOPICS, ...trending])];
  }, [allPosts]);

  // Accounts matching the selected interests, then the general suggestions.
  // Each entry carries the uid needed by the follow button.
  const suggestions = useMemo(() => {
    const scores = new Map(); // uid -> score
    const names = new Map(); // uid -> username
    allPosts.forEach((p) => {
      const name = p.posterPseudo;
      const posterUid = p.posterId;
      if (!name || !posterUid || posterUid === uid) return;
      const text = String(p.content || "").toLowerCase();
      let score = 0;
      selected.forEach((tag) => {
        if (text.includes("#" + tag)) score += 2;
        else if (text.includes(tag)) score += 1;
      });
      if (score) {
        scores.set(posterUid, (scores.get(posterUid) || 0) + score);
        names.set(posterUid, name);
      }
    });
    const result = [];
    const seen = new Set();
    [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .forEach(([posterUid]) => {
        if (seen.has(posterUid) || posterUid === uid) return;
        seen.add(posterUid);
        result.push({ uid: posterUid, username: names.get(posterUid) });
      });
    recommended.forEach((u) => {
      const personUid = u._id || u.userId;
      if (!personUid || seen.has(personUid) || personUid === uid) return;
      seen.add(personUid);
      result.push({ uid: personUid, username: u.username });
    });
    return result
      .filter((person) => person.username !== (user && user.username))
      .slice(0, 10);
  }, [allPosts, selected, recommended, user, uid]);

  const toggleTopic = (topic) => {
    setSelected((prev) =>
      prev.includes(topic)
        ? prev.filter((x) => x !== topic)
        : prev.length >= 3
        ? prev
        : [...prev, topic]
    );
  };

  const handlePseudoChange = (value) => {
    setPseudo(value);
    setIdentifierError("");
  };

  const savePseudo = async () => {
    const value = cleanIdentifierInput(pseudo);
    if (!user || !value || savingPseudo) return;
    if (profileUser && value === profileUser.username) return;
    setIdentifierError("");

    if (!isValidIdentifier(value)) {
      setShakeSignal((s) => s + 1);
      setIdentifierError(t("signup.usernameInvalid"));
      return;
    }

    const available = await isPseudoAvailable(value, uid).catch(() => false);
    if (!available) {
      setIdentifierTaken(true);
      setShakeSignal((s) => s + 1);
      return;
    }

    setSavingPseudo(true);
    const data = await updateUser(user, { username: value });
    setSavingPseudo(false);
    if (data.error) {
      if (/taken/i.test(data.error)) {
        setIdentifierTaken(true);
        setShakeSignal((s) => s + 1);
      } else if (/profanity/i.test(data.error)) {
        setIdentifierError(t("authError.usernameProfanity"));
        setShakeSignal((s) => s + 1);
      } else if (/URL/i.test(data.error)) {
        setIdentifierError(t("authError.usernameUrl"));
        setShakeSignal((s) => s + 1);
      } else {
        setIdentifierError(data.error);
      }
      return;
    }
    setIdentifierTaken(false);
    const newName = data.username || value;
    loginUser({ ...user, username: newName, pseudo: newName });
    setProfileUser((u) => ({ ...(u || {}), username: newName }));
    setPseudo(newName);
  };

  const finish = async (skip = false) => {
    if (demo) {
      navigate("/signup");
      return;
    }
    setSaving(true);
    try {
      const updates = { [`/profils/${uid}/onboarded`]: true };
      if (!skip) updates[`/profils/${uid}/interests`] = selected.join(",");
      await update(ref(db), updates);
    } catch (e) {
      // Rules may not be deployed yet: the choice still helps this session.
    }
    try {
      localStorage.setItem(ONBOARDED_KEY, "1");
    } catch (e) {
      // Storage unavailable.
    }
    setSaving(false);
    navigate("/");
  };

  const handleSaveProfile = async (values) => {
    if (!user || saving) return;
    setSaving(true);
    const data = await updateUser(user, {
      username: values.username,
      avatarUrl: values.avatarUrl,
      bannerUrl: values.bannerUrl,
      bannerColor: values.bannerColor,
      biography: values.biography || "",
      city: values.city || "",
      country: values.country || "",
      website: values.website || "",
    });
    setSaving(false);
    if (!data.error) {
      setBio(values.biography || "");
      setProfileUser((u) => ({
        ...(u || {}),
        username: data.username || values.username,
        avatarUrl: values.avatarUrl,
        biography: values.biography,
      }));
      setEditOpen(false);
    }
  };

  const steps = [t("setup.stepProfile"), t("setup.stepInterests"), t("setup.stepFollow")];

  return (
    <Box
      component="main"
      sx={{ minHeight: "100dvh", display: "flex", width: "100%" }}
    >
      {/* Left: the setup steps */}
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          px: { xs: 2, sm: 5 },
          py: 4,
        }}
      >
      <Card
        sx={{
          p: { xs: 2, sm: 4 },
          width: "100%",
          maxWidth: 520,
          borderRadius: "16px",
          cornerShape: "squircle",
        }}
      >
        <Stack spacing={0.5} sx={{ mb: 2 }}>
          <Typography
            variant="h5"
            sx={{ fontFamily: '"Lexend", sans-serif', fontWeight: 800 }}
          >
            {t("setup.title")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t("setup.subtitle")}
          </Typography>
        </Stack>

        {demo && (
          <Alert severity="info" icon={<Eye size={20} />} sx={{ mb: 2 }}>
            {t("setup.demoHint")}
          </Alert>
        )}

        <Stepper activeStep={step} alternativeLabel sx={{ mb: 3 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {step === 0 && (
          <Stack spacing={2} alignItems="center">
            <UserAvatar
              username={
                (profileUser && profileUser.username) ||
                (user && user.username) ||
                "demo"
              }
              width={96}
              height={96}
            />
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center" }}>
              {bio || t("setup.noBio")}
            </Typography>

            {/* The pseudo is chosen here, after signup. */}
            <Stack
              direction="row"
              spacing={1}
              sx={{ width: "100%", maxWidth: 380 }}
            >
              <IdentifierField
                size="small"
                value={pseudo}
                onChange={handlePseudoChange}
                currentUid={uid}
                disabled={demo}
                helperText={t("setup.usernameHint")}
                errorText={identifierError}
                shakeSignal={shakeSignal}
                onUnavailableChange={setIdentifierTaken}
              />
              <Button
                variant="outlined"
                onClick={savePseudo}
                disabled={
                  demo ||
                  savingPseudo ||
                  identifierTaken ||
                  !cleanIdentifierInput(pseudo) ||
                  (profileUser &&
                    cleanIdentifierInput(pseudo) === profileUser.username)
                }
                sx={{
                  borderRadius: 999,
                  textTransform: "none",
                  flexShrink: 0,
                }}
              >
                {t("setup.saveUsername")}
              </Button>
            </Stack>

            <Button
              variant="outlined"
              startIcon={<UserCircle size={20} />}
              onClick={() => setEditOpen(true)}
              disabled={demo}
            >
              {t("setup.editProfile")}
            </Button>
            {demo && (
              <Typography variant="caption" color="text.secondary">
                {t("setup.demoEditHint")}
              </Typography>
            )}
          </Stack>
        )}

        {step === 1 && (
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              {t("setup.interestsDesc")}
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              {topics.map((topic) => {
                const active = selected.includes(topic);
                return (
                  <Chip
                    key={topic}
                    label={"#" + topic}
                    clickable
                    color={active ? "primary" : "default"}
                    variant={active ? "filled" : "outlined"}
                    onClick={() => toggleTopic(topic)}
                    sx={{ borderRadius: 999, cornerShape: "squircle" }}
                  />
                );
              })}
            </Box>
            <Typography variant="caption" color="text.secondary">
              {t("setup.selectedCount", { count: selected.length })}
            </Typography>
          </Stack>
        )}

        {step === 2 && (
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              {t("setup.followDesc")}
            </Typography>
            {suggestions.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                {t("setup.noSuggestions")}
              </Typography>
            ) : (
              suggestions.map((person) => (
                <Stack
                  key={person.uid}
                  direction="row"
                  spacing={1.5}
                  alignItems="center"
                >
                  <Box
                    sx={{
                      borderRadius: "12px",
                      cornerShape: "squircle",
                      overflow: "hidden",
                      lineHeight: 0,
                      flexShrink: 0,
                    }}
                  >
                    <UserAvatar
                      username={person.username}
                      width={40}
                      height={40}
                    />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                      @{person.username}
                    </Typography>
                  </Box>
                  {demo ? (
                    <Button size="small" variant="outlined" disabled>
                      {t("follow.follow")}
                    </Button>
                  ) : (
                    <FollowButton targetUid={person.uid} size="small" />
                  )}
                </Stack>
              ))
            )}
          </Stack>
        )}

        <Divider sx={{ my: 3 }} />

        <Stack direction="row" spacing={1} justifyContent="space-between">
          <Button
            color="inherit"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            sx={{ textTransform: "none" }}
          >
            {t("setup.back")}
          </Button>
          {step < 2 ? (
            <Button
              variant="contained"
              onClick={() => setStep((s) => s + 1)}
              startIcon={step === 0 ? <Check size={18} /> : <MagicWand size={18} />}
              sx={{
                borderRadius: 999,
                px: 3,
                fontWeight: 700,
                textTransform: "none",
              }}
            >
              {t("setup.next")}
            </Button>
          ) : (
            <Button
              variant="contained"
              onClick={() => finish()}
              disabled={saving}
              startIcon={<Users size={18} />}
              sx={{
                borderRadius: 999,
                px: 3,
                fontWeight: 700,
                textTransform: "none",
              }}
            >
              {t("setup.finish")}
            </Button>
          )}
        </Stack>
        <Box sx={{ textAlign: "center", mt: 1 }}>
          <Button
            size="small"
            color="inherit"
            onClick={() => finish(true)}
            disabled={saving}
            sx={{ textTransform: "none" }}
          >
            {t("setup.skip")}
          </Button>
        </Box>
      </Card>

      {editOpen && profileUser && (
        <ProfileEditDialog
          open={editOpen}
          user={profileUser}
          onClose={() => setEditOpen(false)}
          onSave={handleSaveProfile}
          saving={saving}
          error=""
        />
      )}
      </Box>

      <AuthBrandPanel />
    </Box>
  );
};

export default SetupView;
