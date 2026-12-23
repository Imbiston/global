// GRE - simple, verifiable statistical predictions.
// Every prediction carries its estimated value, the period it concerns, the
// computation date, the data used, an uncertainty and the model's measured
// error. Nothing is presented as a guaranteed result.

import { GRE_CONFIG } from "./config";

// Ordinary least squares on [{ t, v }] points (t in ms, v = value).
// Returns the slope/intercept, the residual error (RMSE) and the sample count.
export const fitLinear = (points) => {
  const list = (points || []).filter(
    (p) => Number.isFinite(p.t) && Number.isFinite(p.v)
  );
  if (list.length < GRE_CONFIG.predictions.minSamples) {
    return { ok: false, reason: "not-enough-data", samples: list.length };
  }
  // Center the time values to keep the computation stable.
  const t0 = list[0].t;
  const xs = list.map((p) => (p.t - t0) / (24 * 60 * 60 * 1000));
  const ys = list.map((p) => p.v);
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  const slope = den ? num / den : 0;
  const intercept = meanY - slope * meanX;

  let squared = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * xs[i] + intercept;
    squared += (ys[i] - predicted) ** 2;
  }
  const rmse = Math.sqrt(squared / n);

  return { ok: true, t0, slope, intercept, rmse, samples: n, meanY };
};

// Projects a value at `horizonDays` from the last point.
export const projectLinear = (
  points,
  horizonDays = GRE_CONFIG.predictions.horizonDays,
  computedAt = Date.now()
) => {
  const fit = fitLinear(points);
  if (!fit.ok) {
    return {
      value: null,
      uncertainty: null,
      reason: fit.reason,
      samples: fit.samples,
      computedAt,
      method: "linear-regression",
    };
  }
  const lastT = Math.max(...points.map((p) => p.t));
  const targetX = (lastT - fit.t0) / (24 * 60 * 60 * 1000) + horizonDays;
  const value = Math.max(0, fit.slope * targetX + fit.intercept);
  return {
    value,
    uncertainty: GRE_CONFIG.predictions.confidenceZ * fit.rmse,
    period: { from: lastT, to: lastT + horizonDays * 24 * 60 * 60 * 1000 },
    computedAt,
    samples: fit.samples,
    method: "linear-regression",
    // Historical performance of the model on the same data.
    modelError: fit.rmse,
    baseline: fit.meanY,
  };
};

// Builds a daily interaction series for one post / author from events.
export const dailySeries = (events, now = Date.now()) => {
  const map = new Map();
  (events || []).forEach(({ at, value = 1 }) => {
    if (!at) return;
    const day = Math.floor(at / (24 * 60 * 60 * 1000));
    map.set(day, (map.get(day) || 0) + value);
  });
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([day, value]) => ({ t: day * 24 * 60 * 60 * 1000, v: value }));
};
