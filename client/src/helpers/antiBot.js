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

const DIFFICULTY = 3; // number of leading hex zeros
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
  // Fallback (non-secure context): FNV-1a repeated to a 64 chars string.
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").repeat(8);
};

export const solveProofOfWork = async (difficulty = DIFFICULTY) => {
  const nonce = Math.random().toString(36).slice(2) + Date.now();
  const prefix = "0".repeat(difficulty);
  const maxAttempts = 300000;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const hash = await sha256(nonce + ":" + attempt);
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
