// Lightweight, invisible anti-bot check for sensitive actions (signup,
// login, account deletion). It works without any server:
// - a honeypot field that bots tend to fill,
// - a minimum delay between page load and submit,
// - a small proof of work (SHA-256) that costs CPU to repeat.
//
// Honest limit: a client-side check can be bypassed by a determined bot.
// The real protection is Firebase App Check (verified server-side) and the
// rate limits of Firebase Auth.

import { useRef, useState } from "react";

const DIFFICULTY = 3; // number of leading hex zeros (~4k SHA-256 on average)
const MIN_DELAY_MS = 1200;

const sha256 = async (text) => {
  if (
    typeof window !== "undefined" &&
    window.crypto &&
    window.crypto.subtle &&
    window.TextEncoder
  ) {
    const data = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fail closed: an insecure fallback would make the proof meaningless.
  return null;
};

export const solveProofOfWork = async (difficulty = DIFFICULTY) => {
  const nonce =
    (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now());
  const prefix = "0".repeat(difficulty);
  const maxAttempts = 300000;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const hash = await sha256(nonce + ":" + attempt);
    if (hash === null) return null;
    if (hash.startsWith(prefix)) return { nonce, attempt, hash };
  }
  return null;
};

// Hook used by the forms. `check()` returns { ok } or { ok: false, reason }.
export const useAntiBot = () => {
  const startedAt = useRef(Date.now());
  const [honeypot, setHoneypot] = useState("");

  const check = async () => {
    if (honeypot) return { ok: false, reason: "honeypot" };
    if (Date.now() - startedAt.current < MIN_DELAY_MS) {
      return { ok: false, reason: "too-fast" };
    }
    const proof = await solveProofOfWork();
    return proof ? { ok: true, proof } : { ok: false, reason: "proof" };
  };

  return { honeypot, setHoneypot, check };
};
