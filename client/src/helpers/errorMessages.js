// Maps the English messages returned by the API layer to i18n keys, so the
// red error alerts follow the browser language too.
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
};

export const translateError = (t, message) => {
  const text = String(message || "").trim();
  if (!text) return text;
  if (ERROR_KEYS[text]) return t(ERROR_KEYS[text]);
  const rate = text.match(/^Too many attempts\. Try again in (\d+)s\.?$/i);
  if (rate) return t("authError.rateLimit", { seconds: rate[1] });
  return text;
};
