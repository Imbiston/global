import { friendlyError } from "../helpers/errorMessages";

// Lightweight post translation.
// Uses the free MyMemory API (no key, CORS enabled) with our own small
// language detection. Results are cached per language + text so a post is
// never translated twice in a session.

const cache = new Map();
const CHUNK = 450; // MyMemory accepts short texts per request

// Common words per language, used for a cheap but careful detection.
const STOPWORDS = {
  fr: "le la les des une un et est que qui pour dans avec pas sur ce cette je tu nous vous il elle mon ma mes ton ta tes au aux du de ne plus tout comme son sa ses ont été être avoir fait mais ou où donc car très bien",
  en: "the and is are you your this that with for not have has was were will would can could should from they them what when where which who how just like get all there their about into over",
  es: "el la los las que y en un una por con para no se es está cómo muy pero más tú tu del al lo le su sus hola amigos amigo estan están todos gracias buenos buenas días señor señora porque cuando donde quien soy eres somos",
  de: "der die das und ist nicht ein eine mit für auf von zu sich dem des ich du wir ihr es hat haben werden wird sind war auch",
  it: "il la che e di un una per con non si è sono questo questa come più ma del della gli le nel",
  pt: "o a os as que e de um uma para com não se é está como muito mas mais você do da dos das em",
};
const WORD_SETS = Object.fromEntries(
  Object.entries(STOPWORDS).map(([code, words]) => [
    code,
    new Set(words.split(" ")),
  ])
);

// Keep only letters/spaces: URLs, @mentions, #tags, emojis and punctuation
// must not influence the language decision.
const cleanForDetection = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[@#][\p{L}\p{N}_.]+/gu, " ")
    .replace(/[^\p{L}\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

// Returns "fr" | "en" | "es" | "de" | "it" | "pt" | "unknown".
export const detectLanguage = (text) => {
  const clean = cleanForDetection(text);
  const words = clean.split(" ").filter((w) => w.length > 1);
  // Too short to be sure: better not translate than translate wrongly.
  if (words.length < 3) return "unknown";

  const scores = {};
  Object.keys(WORD_SETS).forEach((code) => {
    scores[code] = words.reduce(
      (total, word) => total + (WORD_SETS[code].has(word) ? 1 : 0),
      0
    );
  });
  // Accents are a strong French signal.
  const accents = (clean.match(/[àâçéèêëîïôûùüÿœ]/g) || []).length;
  scores.fr += accents * 1.5;

  const [best, bestScore] = Object.entries(scores).sort(
    (a, b) => b[1] - a[1]
  )[0];
  // Not enough evidence: leave the text alone.
  if (bestScore < 2) return "unknown";
  return best;
};

const splitChunks = (text, max = CHUNK) => {
  const chunks = [];
  let rest = String(text || "");
  while (rest.length > max) {
    let cut = rest.lastIndexOf(" ", max);
    if (cut < max * 0.5) cut = max;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest.trim()) chunks.push(rest);
  return chunks;
};

const translateChunk = async (chunk, source, target) => {
  const url =
    "https://api.mymemory.translated.net/get?q=" +
    encodeURIComponent(chunk) +
    "&langpair=" +
    encodeURIComponent(source + "|" + target);
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Translation service unavailable");
  const data = await res.json();
  const text = data && data.responseData && data.responseData.translatedText;
  if (!text || /MYMEMORY WARNING|INVALID/i.test(text)) {
    throw new Error("Translation failed");
  }
  return text;
};

const SUPPORTED_LANGS = ["en", "fr", "es", "de", "it", "pt"];

export const translateText = async (text, targetLang) => {
  const clean = String(text || "").trim();
  if (!clean) return { skipped: true };
  // Any of the site's languages can be the target.
  const target = SUPPORTED_LANGS.includes(targetLang) ? targetLang : "en";
  const source = detectLanguage(clean);

  if (source === target) return { sameLanguage: true, detected: source };
  // Short / ambiguous / media-only texts are not translated.
  if (source === "unknown") return { skipped: true, detected: source };

  const key = target + "|" + clean;
  if (cache.has(key)) return cache.get(key);

  try {
    const chunks = splitChunks(clean);
    const parts = [];
    for (const chunk of chunks) {
      parts.push(await translateChunk(chunk, source, target));
    }
    const result = {
      text: parts.join(" ").replace(/\s+/g, " ").trim(),
      detected: source,
    };
    cache.set(key, result);
    return result;
  } catch (e) {
    // Errors are not cached so the user can retry.
    return { error: friendlyError(e) };
  }
};
