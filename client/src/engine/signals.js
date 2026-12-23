// GRE - user signal helpers: time decay and weight normalization.

import { GRE_CONFIG } from "./config";

const DAY_MS = 24 * 60 * 60 * 1000;

// Exponential decay: an interaction loses half of its weight every
// `halfLifeDays`. Recent interactions matter more, old ones fade out.
export const timeDecay = (
  timestamp,
  halfLifeDays = GRE_CONFIG.decay.interestHalfLifeDays,
  now = Date.now()
) => {
  if (!timestamp) return 0;
  const ageDays = Math.max(0, now - timestamp) / DAY_MS;
  return Math.pow(0.5, ageDays / Math.max(0.5, halfLifeDays));
};

// L2-normalizes a Map<string, number> so different signals are comparable.
export const normalizeWeights = (map) => {
  let norm = 0;
  map.forEach((value) => {
    norm += value * value;
  });
  norm = Math.sqrt(norm) || 1;
  const normalized = new Map();
  map.forEach((value, key) => normalized.set(key, value / norm));
  return normalized;
};

// Min-max normalization of a numeric array (safe for constant arrays).
export const normalizeScores = (values) => {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 0.5);
  return values.map((value) => (value - min) / (max - min));
};

// Bounded, saturating transform: 0 -> 0, large values approach `cap`.
export const saturate = (value, cap = 1) => {
  const v = Math.max(0, Number(value) || 0);
  return cap === 1 ? v / (1 + v) : cap * (v / (v + cap));
};
