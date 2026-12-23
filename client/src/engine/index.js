// Global Recommendation Engine (GRE) - public entry point.
//
// Modules:
// - config:    every weight / threshold, in one place
// - signals:   time decay and normalization of user signals
// - diversity: diversity re-ranking and ratio
// - trends:    trend detection (velocity, authors, persistence, anomaly)
// - predictions: simple, verifiable statistical projections
// - evaluation: offline metrics (precision@k, recall@k, nDCG@k, MRR, MAE)
// - feedback:  explicit user feedback stored in Firebase
// - analytics: real counters and latency tracking
//
// The post ranking itself lives in api/recommendations.js and uses
// GRE_CONFIG for its weights.

export { GRE_CONFIG } from "./config";
export { timeDecay, normalizeWeights, normalizeScores, saturate } from "./signals";
export { diversifyRanked, diversityRatio } from "./diversity";
export { detectTrends } from "./trends";
export {
  fitLinear,
  projectLinear,
  dailySeries,
} from "./predictions";
export {
  precisionAtK,
  recallAtK,
  ndcgAtK,
  meanReciprocalRank,
  meanAbsoluteError,
} from "./evaluation";
export {
  FEEDBACK_TYPES,
  NEGATIVE_FEEDBACK,
  setRecommendationFeedback,
  getRecommendationFeedback,
  clearRecommendationFeedback,
  hiddenPostIds,
} from "./feedback";
export {
  trackEvent,
  recordLatency,
  averageLatency,
  getMetrics,
  resetMetrics,
} from "./analytics";
