// Canonical identifier rules: lowercase letters, digits and . _ - only,
// 3 to 30 characters, starting with a letter/digit and never ending with a dot.
// The leading "@" is a fixed prefix shown in the UI, not part of the value.
export const IDENTIFIER_REGEX = /^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9_-]$/;

// While typing, keep a trailing dot so "foo.bar" can be composed; reject
// uppercase, spaces, "@" and any character other than . _ - and alphanumerics.
export const sanitizeIdentifierTyping = (raw) =>
  String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/^\.+/, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, 30);

// Canonical value used for validation, availability checks and saving.
export const cleanIdentifierInput = (raw) =>
  sanitizeIdentifierTyping(raw).replace(/\.+$/, "");

export const isValidIdentifier = (value) => IDENTIFIER_REGEX.test(value);
