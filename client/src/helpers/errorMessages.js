// Maps API and Firebase errors to clean, human-readable i18n messages.
// No raw Firebase code or "Firebase: Error (auth/...)" string ever reaches the UI.
import { DICT } from "./i18n";

const ERROR_KEYS = {
  "All input required": "authError.allRequired",
  "Must be a valid email address": "authError.invalidEmail",
  "Email already in use": "authError.emailInUse",
  "Email or password incorrect": "authError.badCredentials",
  "Password must be at least 6 characters long": "authError.passwordShort",
  "Password must be 8-128 characters with at least one letter and one number":
    "authError.passwordRules",
  "Username is already taken": "authError.usernameTaken",
  "Username cannot contain profanity": "authError.usernameProfanity",
  "Username cannot contain a URL": "authError.usernameUrl",
  "You must accept the Terms and Privacy Policy and confirm your age":
    "authError.consent",
  "Email address is too long": "authError.emailTooLong",
  "Enter a valid email address first": "authError.emailFirst",
  "Too many attempts, try again later": "authError.tooMany",
  "User does not exist": "authError.userMissing",
  "User profile not found": "authError.profileMissing",
  "Not logged in": "authError.notLoggedIn",
  "Not authorized": "authError.notAuthorized",
  "Missing data": "authError.missingData",
  "Invalid tier": "authError.invalidTier",
  "This account cannot be moderated.": "authError.cannotModerate",
  "This account's certification cannot be removed.":
    "authError.cannotRemoveCert",
  "Avatar URL must start with http:// or https://": "authError.avatarUrl",
  "Banner URL must start with http:// or https://": "authError.bannerUrl",
  "Avatar URL must start with https://": "authError.avatarUrl",
  "Banner URL must start with https://": "authError.bannerUrl",
  "Banner color must be a valid hex color": "authError.bannerColor",
  "Links are not allowed in the bio": "authError.bioLinks",
  "Biography cannot contain profanity": "authError.bioProfanity",
  "City cannot be longer than 80 characters": "authError.cityLong",
  "Please choose a valid country": "authError.country",
  "Website must be a valid URL (e.g. https://example.com)":
    "authError.website",
  "For security, please log out, log back in, then delete your account":
    "authError.deleteRelogin",
  "This email already has an account. Log in with your password.":
    "authError.accountExists",
  "The Google window was blocked. Allow pop-ups and try again.":
    "authError.popupBlocked",
  "Registrations and sign-ins are temporarily unavailable. Global is currently closed.":
    "authError.serviceClosed",
  "This account has been disabled.": "authError.accountDisabled",
  "Network error. Check your connection and try again.": "authError.network",
  "Something went wrong. Please try again.": "authError.generic",
  "Action refused by the server.": "authError.notAuthorized",
};

// Firebase Auth / Realtime Database error codes -> i18n keys.
const FIREBASE_CODE_KEYS = {
  // Sign-in / sign-up providers disabled (site closed / maintenance).
  "auth/operation-not-allowed": "authError.serviceClosed",
  "auth/admin-restricted-operation": "authError.serviceClosed",
  "auth/app-not-authorized": "authError.serviceClosed",
  "auth/api-key-not-valid": "authError.serviceClosed",
  "auth/invalid-api-key": "authError.serviceClosed",
  "auth/unauthorized-domain": "authError.serviceClosed",
  // Credentials & account state.
  "auth/email-already-in-use": "authError.emailInUse",
  "auth/invalid-email": "authError.invalidEmail",
  "auth/weak-password": "authError.passwordRules",
  "auth/user-not-found": "authError.badCredentials",
  "auth/wrong-password": "authError.badCredentials",
  "auth/invalid-credential": "authError.badCredentials",
  "auth/user-disabled": "authError.accountDisabled",
  "auth/account-exists-with-different-credential": "authError.accountExists",
  "auth/requires-recent-login": "authError.deleteRelogin",
  // Rate limits, network, popups.
  "auth/too-many-requests": "authError.tooMany",
  "auth/network-request-failed": "authError.network",
  "auth/popup-blocked": "authError.popupBlocked",
  "auth/popup-closed-by-user": "login.googleCancelled",
  "auth/cancelled-popup-request": "login.googleCancelled",
  "auth/web-storage-unsupported": "authError.generic",
  // Realtime Database permission errors.
  PERMISSION_DENIED: "authError.notAuthorized",
  "permission-denied": "authError.notAuthorized",
  UNAVAILABLE: "authError.network",
  unavailable: "authError.network",
};

const FIREBASE_CODE_RE = /\b((?:auth\/[a-z0-9-]+)|(?:PERMISSION_DENIED|UNAVAILABLE|permission-denied))\b/i;

const keyForError = (error) => {
  const raw = typeof error === "string"
    ? error.trim()
    : String((error && (error.message || error.code)) || "").trim();
  if (!raw) return null;

  const code = (error && error.code) || "";
  if (code && FIREBASE_CODE_KEYS[code]) return FIREBASE_CODE_KEYS[code];

  // Catch codes embedded in Firebase's verbose message string too.
  const match = raw.match(FIREBASE_CODE_RE);
  if (match) return FIREBASE_CODE_KEYS[match[1]] || "authError.generic";

  if (ERROR_KEYS[raw]) return ERROR_KEYS[raw];
  if (/^Too many attempts\. Try again in \d+s\.?$/i.test(raw)) {
    return { key: "authError.rateLimit", seconds: raw.match(/(\d+)s/)[1] };
  }

  // Last safety net: never show a raw "Firebase: ..." technical message.
  if (/^Firebase[:\s]/i.test(raw) || /\bauth\/[a-z-]+\b/i.test(raw)) {
    return "authError.generic";
  }
  return null;
};

// Plain English version used at the API boundary, so even UI surfaces that
// display an error directly (Snackbar, helperText, Alert) stay human-readable.
export const friendlyError = (error) => {
  const found = keyForError(error);
  if (!found) {
    return typeof error === "string" ? error.trim() : "Something went wrong. Please try again.";
  }
  if (typeof found === "object") {
    return (DICT.en[found.key] || "").replace("{seconds}", found.seconds);
  }
  return DICT.en[found] || "Something went wrong. Please try again.";
};

export const translateError = (t, error) => {
  const found = keyForError(error);
  if (!found) {
    return typeof error === "string" ? error.trim() : "";
  }
  if (typeof found === "object") {
    return t(found.key, { seconds: found.seconds });
  }
  return t(found);
};
