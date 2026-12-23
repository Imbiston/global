// GRE - offline evaluation metrics.
// Used to compare two versions of the engine before changing the real
// recommendations.

// recommended / relevant: arrays of item ids.
export const precisionAtK = (recommended, relevant, k) => {
  const rec = (recommended || []).slice(0, k);
  if (!rec.length) return 0;
  const rel = new Set(relevant || []);
  return rec.filter((id) => rel.has(id)).length / rec.length;
};

export const recallAtK = (recommended, relevant, k) => {
  const rel = new Set(relevant || []);
  if (!rel.size) return 0;
  const rec = (recommended || []).slice(0, k);
  return rec.filter((id) => rel.has(id)).length / rel.size;
};

// ranked: ordered ids, relevance: Map/object id -> gain (>= 0).
export const ndcgAtK = (ranked, relevance, k) => {
  const gainOf = (id) =>
    typeof relevance === "function"
      ? relevance(id)
      : (relevance && (relevance.get ? relevance.get(id) : relevance[id])) || 0;
  const dcg = (list) =>
    list.reduce(
      (total, id, index) => total + gainOf(id) / Math.log2(index + 2),
      0
    );
  const actual = dcg((ranked || []).slice(0, k));
  // Ideal DCG: every available gain, sorted, in the best possible order.
  const idealGains = [...(relevance instanceof Map
    ? [...relevance.values()]
    : typeof relevance === "object" && relevance
    ? Object.values(relevance)
    : [])]
    .sort((a, b) => b - a)
    .slice(0, k);
  const idealDcg = idealGains.reduce(
    (total, gain, index) => total + gain / Math.log2(index + 2),
    0
  );
  return idealDcg ? actual / idealDcg : 0;
};

// lists: arrays of ranked lists of booleans (true = relevant hit).
export const meanReciprocalRank = (lists) => {
  const values = (lists || []).map((list) => {
    const index = (list || []).findIndex(Boolean);
    return index >= 0 ? 1 / (index + 1) : 0;
  });
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : 0;
};

export const meanAbsoluteError = (predictions, actuals) => {
  const pairs = (predictions || [])
    .map((value, index) => [value, (actuals || [])[index]])
    .filter(
      ([predicted, actual]) =>
        Number.isFinite(predicted) && Number.isFinite(actual)
    );
  if (!pairs.length) return null;
  return (
    pairs.reduce((total, [predicted, actual]) => total + Math.abs(predicted - actual), 0) /
    pairs.length
  );
};


