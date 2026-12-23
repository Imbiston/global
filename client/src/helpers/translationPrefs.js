// Translation preferences: the target language is saved both locally (for an
// instant read) and on the user's Firebase profile (to follow them across
// devices, like the language and motion preferences).

import { ref, get, set } from "firebase/database";
import { db } from "../firebase";

const DEFAULT_KEY = "Global:translateDefault";
const EXTRA_KEY = "Global:translateLangs";
const MAX_LANGS = 3;

export const TRANSLATION_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
  { code: "de", label: "Deutsch" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
];

export const isValidTranslateLang = (code) =>
  code === "auto" || TRANSLATION_LANGUAGES.some((l) => l.code === code);

export const readTranslationPrefs = () => {
  try {
    const defaultLang = localStorage.getItem(DEFAULT_KEY) || "auto";
    const parsed = JSON.parse(localStorage.getItem(EXTRA_KEY) || "[]");
    const extraLangs = Array.isArray(parsed)
      ? parsed.filter((code) => typeof code === "string")
      : [];
    return { defaultLang, extraLangs };
  } catch (e) {
    return { defaultLang: "auto", extraLangs: [] };
  }
};

// Local only (fast, synchronous, used by the post renderer).
export const writeTranslationPrefs = ({ defaultLang, extraLangs }) => {
  try {
    if (defaultLang) localStorage.setItem(DEFAULT_KEY, defaultLang);
    localStorage.setItem(
      EXTRA_KEY,
      JSON.stringify((extraLangs || []).slice(0, MAX_LANGS))
    );
  } catch (e) {
    // Storage unavailable: preferences won't persist locally.
  }
};

// Mirrors a value coming from the profile into the local cache.
export const cacheTranslationLang = (lang) => {
  if (!isValidTranslateLang(lang)) return;
  writeTranslationPrefs({ ...readTranslationPrefs(), defaultLang: lang });
};

// Reads the preference stored on the profile and mirrors it locally.
export const loadTranslationLang = async (uid) => {
  if (!uid) return null;
  try {
    const snap = await get(ref(db, `profils/${uid}/translateLang`));
    if (!snap.exists()) return null;
    const value = snap.val();
    if (!isValidTranslateLang(value)) return null;
    writeTranslationPrefs({ ...readTranslationPrefs(), defaultLang: value });
    return value;
  } catch (e) {
    return null;
  }
};

// Saves locally + on the profile (best effort: the local value always works).
export const saveTranslationLang = async (uid, defaultLang, extraLangs = []) => {
  writeTranslationPrefs({ defaultLang, extraLangs });
  if (!uid) return false;
  try {
    await set(ref(db, `profils/${uid}/translateLang`), defaultLang);
    return true;
  } catch (e) {
    return false;
  }
};

// Single target language: every post not written in it is translated into it.
// The UI language is used when the preference is "auto".
export const resolveTranslationLangs = (uiLang) => {
  const { defaultLang } = readTranslationPrefs();
  const base = defaultLang === "auto" ? uiLang : defaultLang;
  return base ? [base] : [];
};
