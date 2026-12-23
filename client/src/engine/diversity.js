// GRE - diversity re-ranking: avoid runs of the same author / topic while
// keeping the best posts near the top.

import { GRE_CONFIG } from "./config";

// ranked: [{ score, author, topic?, item? }] sorted by score desc.
// Returns the same entries, re-ordered.
export const diversifyRanked = (
  ranked,
  {
    maxPerAuthor = GRE_CONFIG.limits.maxPerAuthor,
    window = GRE_CONFIG.limits.diversityWindow,
    penalty = GRE_CONFIG.limits.diversityPenalty,
  } = {}
) => {
  const entries = [...(ranked || [])];
  const authorCounts = new Map();
  const topicCounts = new Map();
  const result = [];

  while (entries.length) {
    const size = Math.min(entries.length, window);
    let bestIndex = 0;
    let bestAdjusted = -Infinity;
    for (let i = 0; i < size; i++) {
      const entry = entries[i];
      const authorRepeats = authorCounts.get(entry.author) || 0;
      const topicRepeats = topicCounts.get(entry.topic) || 0;
      // Hard cap on the same author, softer penalty on repeated topics.
      const capped = authorRepeats >= maxPerAuthor ? 1000 : 0;
      const adjusted =
        entry.score - authorRepeats * penalty - topicRepeats * (penalty / 2) - capped;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIndex = i;
      }
    }
    const [chosen] = entries.splice(bestIndex, 1);
    authorCounts.set(chosen.author, (authorCounts.get(chosen.author) || 0) + 1);
    if (chosen.topic) {
      topicCounts.set(chosen.topic, (topicCounts.get(chosen.topic) || 0) + 1);
    }
    result.push(chosen);
  }

  return result;
};

// Share of distinct values (authors, topics…) in a list, 0..1.
export const diversityRatio = (items, keyFn) => {
  const list = items || [];
  if (!list.length) return 0;
  const keys = new Set(list.map(keyFn));
  return keys.size / list.length;
};
