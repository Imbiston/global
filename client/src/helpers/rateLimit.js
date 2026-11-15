// Lightweight client-side rate limiting (sliding window, persisted in
// localStorage so it survives reloads). This raises the bar against
// scripted abuse on a single device — it is NOT a substitute for server
// enforcement (Firebase Auth quotas, RTDB rules, App Check).

const KEY_PREFIX = "wouaff_rl_";

const readBucket = (action) => {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + action);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((t) => typeof t === "number") : [];
  } catch {
    return [];
  }
};

const writeBucket = (action, arr) => {
  try {
    localStorage.setItem(KEY_PREFIX + action, JSON.stringify(arr));
  } catch {
    // storage full / private mode — rate limiting just won't persist
  }
};

// Returns { allowed: true } or { allowed: false, retryAfterSec }
export const hitRateLimit = (action, max, windowMs) => {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = readBucket(action).filter((t) => t > cutoff);

  if (bucket.length >= max) {
    const oldest = bucket[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    writeBucket(action, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.push(now);
  writeBucket(action, bucket);
  return { allowed: true };
};

export const rateLimitError = (retryAfterSec) =>
  `Too many attempts. Try again in ${retryAfterSec}s.`;
