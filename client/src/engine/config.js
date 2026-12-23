// Global Recommendation Engine (GRE) - central configuration.
// Every weight lives here so the engine can be tuned without touching the
// algorithms. These are starting values, not "scientifically optimal" ones:
// they are meant to be adjusted with real evaluation results.

export const GRE_CONFIG = {
  version: "1.0.0",

  // Weights used by the post ranking. Positive = boost, negative = penalty.
  weights: {
    topic: 80, // interest / keyword similarity
    social: 8, // followed author
    author: 1, // author affinity (already weighted upstream)
    socialLikes: 1, // likes from people you follow / chat with
    quality: 1, // content quality (length, structure, uniqueness)
    freshness: 12, // recency
    velocity: 1, // engagement per hour
    engagement: 1, // raw likes / comments / views
    own: 120, // your own recent posts (kept visible)
    seen: -30, // already opened
    feedback: 25, // explicit feedback ("more like this")
    negative: -1000, // "not interested" / hidden topic
  },

  // Time decay of the interests (half-life, in days).
  decay: {
    interestHalfLifeDays: 7,
    interactionHalfLifeDays: 14,
  },

  // Candidate generation / ranking limits.
  limits: {
    maxCandidates: 500,
    maxPerAuthor: 2,
    diversityWindow: 12,
    diversityPenalty: 15,
    maxTranslations: 3,
  },

  // Trend detection thresholds.
  trends: {
    windowDays: 7,
    minAuthors: 3,
    risingVelocity: 1.5,
    fallingVelocity: 0.6,
    anomalyPostsPerAuthor: 5,
    anomalyVelocity: 6,
  },

  // Prediction guard rails.
  predictions: {
    minSamples: 3,
    confidenceZ: 1.96, // ~95% interval for the uncertainty
    horizonDays: 7,
  },
};
