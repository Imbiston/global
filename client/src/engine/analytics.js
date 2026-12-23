// GRE - lightweight analytics: real counters only, persisted on the device.
// No fake numbers: a metric that was never recorded stays absent.

const KEY = "Global:greMetrics";

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
};

const write = (metrics) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(metrics));
  } catch (e) {
    // Storage unavailable: metrics are lost, never faked.
  }
};

export const trackEvent = (name, amount = 1) => {
  if (!name) return read();
  const metrics = read();
  metrics[name] = (metrics[name] || 0) + amount;
  write(metrics);
  return metrics;
};

export const recordLatency = (name, ms) => {
  if (!name || !Number.isFinite(ms)) return;
  const metrics = read();
  metrics[name + "_ms"] = (metrics[name + "_ms"] || 0) + ms;
  metrics[name + "_count"] = (metrics[name + "_count"] || 0) + 1;
  write(metrics);
};

export const averageLatency = (name) => {
  const metrics = read();
  const count = metrics[name + "_count"] || 0;
  return count ? metrics[name + "_ms"] / count : null;
};

export const getMetrics = () => read();

export const resetMetrics = () => write({});
