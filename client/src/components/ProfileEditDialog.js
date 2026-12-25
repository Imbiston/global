import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
} from "@mui/material";
import {
  ImageSquare,
  Palette,
  PencilSimple as Edit,
  Trash,
  X as CloseIcon,
} from "@phosphor-icons/react";
import React, { useEffect, useRef, useState } from "react";
import { uploadGlobalImage } from "../api/images";
import { isReservedUsername } from "../helpers/reservedUsernames";
import { cleanIdentifierInput } from "../helpers/identifier";
import { useI18n } from "../helpers/i18n";
import { looksLikeUrl, normalizeWebsite } from "../helpers/validation";
import { getTierForUid } from "./CertifiedBadge";
import ProfileBanner from "./ProfileBanner";
import ProfileFieldsEditor from "./ProfileFieldsEditor";
import { useResolvedImage } from "../hooks/useResolvedImage";

// Dedicated "edit profile" interface: it reconstructs the profile header
// (banner + avatar) and shows only the editable fields — never the posts.
// Clicking the banner opens a menu to choose a color or an image file;
// the file option is reserved for certified accounts (Gold / Global Plus).
const ProfileEditDialog = ({
  open,
  user,
  onClose,
  onSave,
  saving = false,
  error = "",
}) => {
  const { t } = useI18n();
  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);
  const colorInputRef = useRef(null);

  const [username, setUsername] = useState("");
  const [biography, setBiography] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [website, setWebsite] = useState("");
  const [bannerColor, setBannerColor] = useState("#1976d2");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");

  const [tier, setTier] = useState(null);
  const [bannerMenuAnchor, setBannerMenuAnchor] = useState(null);
  const [avatarMenuAnchor, setAvatarMenuAnchor] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [fieldError, setFieldError] = useState("");
  // Preview only: /i/<id> URLs need resolving before <img> can show them.
  const resolvedAvatarUrl = useResolvedImage(avatarUrl);

  const canUseBannerImage =
    tier === "plus" ||
    tier === "gold" ||
    tier === "verified" ||
    tier === "official";

  // Re-initialise every time the dialog opens or the viewed user changes.
  useEffect(() => {
    if (!open || !user) return;
    setUsername(user.username || "");
    setBiography(user.biography || "");
    setCity(user.city || "");
    setCountry(user.country || "");
    setWebsite(user.website || "");
    setBannerColor(user.bannerColor || "#1976d2");
    setAvatarUrl(user.avatarUrl || "");
    setBannerUrl(user.bannerUrl || "");
    setUploadError("");
    setFieldError("");
    setUploadingAvatar(false);
    setUploadingBanner(false);
    setBannerMenuAnchor(null);
    setAvatarMenuAnchor(null);
  }, [open, user]);

  // Closing without saving discards the draft: nothing is written to the
  // profile until the Save button is pressed.
  useEffect(() => {
    if (open) return;
    setBannerMenuAnchor(null);
    setAvatarMenuAnchor(null);
    setUploadError("");
    setFieldError("");
  }, [open]);

  // Certified tiers can use a banner image; everybody can pick a color.
  // "verified" is the Gold tier, "plus" is Global Plus, "official" is staff.
  useEffect(() => {
    if (!open || !user || !user._id) {
      setTier(null);
      return;
    }
    let cancelled = false;
    getTierForUid(user._id).then((t) => {
      if (!cancelled) setTier(t);
    });
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  const handleFieldChange = (field, value) => {
    if (field === "username") setUsername(value);
    else if (field === "biography") setBiography(value);
    else if (field === "city") setCity(value);
    else if (field === "country") setCountry(value);
    else if (field === "website") setWebsite(value);
  };

  const pickImage = async (e, target) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;

    const setUploading =
      target === "avatar" ? setUploadingAvatar : setUploadingBanner;

    setUploading(true);
    setUploadError("");
    try {
      const result = await uploadGlobalImage(file);
      if (result.error) {
        setUploadError(result.error);
      } else if (target === "avatar") {
        setAvatarUrl(result.url);
      } else {
        setBannerUrl(result.url);
      }
    } catch (err) {
      setUploadError(t("profileEdit.uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  const closeBannerMenu = () => setBannerMenuAnchor(null);

  const chooseBannerColor = () => {
    closeBannerMenu();
    if (colorInputRef.current) colorInputRef.current.click();
  };

  const chooseBannerFile = () => {
    if (!canUseBannerImage) return;
    closeBannerMenu();
    if (bannerInputRef.current) bannerInputRef.current.click();
  };

  const removeBannerImage = () => {
    closeBannerMenu();
    setBannerUrl("");
  };

  const closeAvatarMenu = () => setAvatarMenuAnchor(null);

  const chooseAvatarFile = () => {
    closeAvatarMenu();
    if (avatarInputRef.current) avatarInputRef.current.click();
  };

  const removeAvatarImage = () => {
    closeAvatarMenu();
    setAvatarUrl("");
  };

  const handleSubmit = () => {
    const nextUsername = cleanIdentifierInput(username);

    if (!nextUsername) {
      setFieldError(t("profileEdit.usernameEmpty"));
      return;
    }

    const usernameChanged =
      nextUsername.toLowerCase() !==
      String(user?.username || "").toLowerCase();
    if (usernameChanged) {
      if (looksLikeUrl(nextUsername)) {
        setFieldError(t("profileEdit.usernameLinks"));
        return;
      }
      if (isReservedUsername(nextUsername)) {
        setFieldError(t("profileEdit.usernameReserved"));
        return;
      }
    }

    if (looksLikeUrl(biography)) {
      setFieldError(t("profileEdit.bioLinks"));
      return;
    }

    const websiteResult = normalizeWebsite(website);
    if (!websiteResult.ok) {
      setFieldError(t("profileEdit.websiteInvalid"));
      return;
    }

    setFieldError("");
    onSave({
      username: nextUsername,
      biography,
      city: city.trim(),
      country,
      website: websiteResult.url,
      bannerColor,
      avatarUrl,
      bannerUrl,
    });
  };

  const squareAvatar = tier === "business";
  const initial = (username || user?.username || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      PaperProps={{ sx: { borderRadius: 2, overflow: "hidden" } }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          pr: 1,
        }}
      >
        {t("profile.edit")}
        <IconButton onClick={onClose} aria-label={t("profileEdit.close")}>
          <CloseIcon size={20} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 0 }}>
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pickImage(e, "avatar")}
        />
        <input
          ref={bannerInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pickImage(e, "banner")}
        />
        <input
          ref={colorInputRef}
          type="color"
          value={bannerColor}
          onChange={(e) => {
            // Picking a color replaces the banner image (draft only: the
            // profile is updated when Save is pressed).
            setBannerColor(e.target.value);
            setBannerUrl("");
          }}
          aria-hidden="true"
          tabIndex={-1}
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            opacity: 0,
            border: 0,
            padding: 0,
            pointerEvents: "none",
          }}
        />

        {/* Banner — click opens the color / file menu */}
        <Box sx={{ px: { xs: 1.5, sm: 2 }, pt: { xs: 1.5, sm: 2 } }}>
          <ProfileBanner
            bannerUrl={bannerUrl}
            bannerColor={bannerColor}
            onEdit={(e) => {
              if (!uploadingBanner) setBannerMenuAnchor(e.currentTarget);
            }}
            onImageError={() => {
              setBannerUrl("");
              setUploadError(t("profileEdit.bannerUnavailable"));
            }}
            uploading={uploadingBanner}
            editLabel={t("profileEdit.editBanner")}
          />
        </Box>

        {/* Avatar overlapping the banner, with its own pencil overlay */}
        <Box sx={{ px: 2, mt: -5, position: "relative", zIndex: 1 }}>
          <Box
            sx={{
              position: "relative",
              width: 96,
              height: 96,
              borderRadius: squareAvatar ? "12px" : "50%",
              border: "4px solid",
              borderColor: "background.paper",
              bgcolor: "background.paper",
              lineHeight: 0,
              overflow: "hidden",
            }}
          >
            <Avatar
              alt={username ? `@${username}` : t("profileEdit.avatar")}
              src={resolvedAvatarUrl || undefined}
              imgProps={{
                onError: () => {
                  setAvatarUrl("");
                  setUploadError(t("profileEdit.avatarUnavailable"));
                },
              }}
              sx={{
                width: "100%",
                height: "100%",
                borderRadius: squareAvatar ? "8px" : "50%",
                bgcolor: "primary.main",
                fontSize: 38,
                fontWeight: 700,
              }}
            >
              {initial}
            </Avatar>

            <Box
              role="button"
              tabIndex={0}
              aria-label={t("profileEdit.editAvatar")}
              onClick={(e) => {
                if (!uploadingAvatar) setAvatarMenuAnchor(e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (!uploadingAvatar) {
                    setAvatarMenuAnchor(e.currentTarget);
                  }
                }
              }}
              sx={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: "rgba(0,0,0,0.45)",
                cursor: uploadingAvatar ? "default" : "pointer",
                opacity: 0,
                transition: "opacity 150ms ease",
                "&:hover, &:focus-visible": { opacity: 1, outline: "none" },
                "@media (hover: none)": { opacity: 1 },
              }}
            >
              {uploadingAvatar ? (
                <CircularProgress size={24} sx={{ color: "#fff" }} />
              ) : (
                <Edit size={24} color="#fff" />
              )}
            </Box>
          </Box>
        </Box>

        <Box sx={{ px: 2, pt: 1.5, pb: 2 }}>
          <ProfileFieldsEditor
            values={{ username, biography, city, country, website }}
            onChange={handleFieldChange}
          />

          {uploadError && (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              {uploadError}
            </Alert>
          )}
          {fieldError && (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              {fieldError}
            </Alert>
          )}
          {error && (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              {error}
            </Alert>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.5 }}>
        <Button onClick={onClose} sx={{ textTransform: "none" }}>
          {t("profileEdit.cancel")}
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={saving || uploadingAvatar || uploadingBanner}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          {saving ? t("profileEdit.saving") : t("profileEdit.save")}
        </Button>
      </DialogActions>

      <Menu
        anchorEl={bannerMenuAnchor}
        open={Boolean(bannerMenuAnchor)}
        onClose={closeBannerMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        transformOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <MenuItem onClick={chooseBannerColor}>
          <ListItemIcon>
            <Palette size={20} />
          </ListItemIcon>
          {t("profileEdit.chooseColor")}
        </MenuItem>
        <MenuItem disabled={!canUseBannerImage} onClick={chooseBannerFile}>
          <ListItemIcon>
            <ImageSquare size={20} />
          </ListItemIcon>
          <ListItemText
            primary={t("profileEdit.uploadImage")}
            secondary={
              canUseBannerImage
                ? t("profileEdit.imageFormats")
                : t("profileEdit.reservedGold")
            }
          />
        </MenuItem>
        {bannerUrl && (
          <MenuItem onClick={removeBannerImage} sx={{ color: "error.main" }}>
            <ListItemIcon sx={{ color: "error.main" }}>
              <Trash size={20} />
            </ListItemIcon>
            {t("profileEdit.removeBanner")}
          </MenuItem>
        )}
      </Menu>

      <Menu
        anchorEl={avatarMenuAnchor}
        open={Boolean(avatarMenuAnchor)}
        onClose={closeAvatarMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        transformOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <MenuItem onClick={chooseAvatarFile}>
          <ListItemIcon>
            <ImageSquare size={20} />
          </ListItemIcon>
          <ListItemText
            primary={t("profileEdit.importImage")}
            secondary={t("profileEdit.imageFormats")}
          />
        </MenuItem>
        {avatarUrl && (
          <MenuItem onClick={removeAvatarImage} sx={{ color: "error.main" }}>
            <ListItemIcon sx={{ color: "error.main" }}>
              <Trash size={20} />
            </ListItemIcon>
            <ListItemText
              primary={t("profileEdit.removeImage")}
              secondary={t("profileEdit.defaultPicture")}
            />
          </MenuItem>
        )}
      </Menu>
    </Dialog>
  );
};

export default ProfileEditDialog;
