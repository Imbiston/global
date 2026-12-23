import { timeDecay, normalizeScores } from "./signals";
import { diversifyRanked, diversityRatio } from "./diversity";
import { detectTrends } from "./trends";
import { fitLinear, projectLinear, dailySeries } from "./predictions";
import {
  precisionAtK,
  recallAtK,
  ndcgAtK,
  meanReciprocalRank,
  meanAbsoluteError,
} from "./evaluation";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22);

describe("signals", () => {
  test("timeDecay halves the weight after one half-life", () => {
    const half = timeDecay(NOW - 7 * DAY, 7, NOW);
    expect(half).toBeCloseTo(0.5, 5);
    expect(timeDecay(NOW, 7, NOW)).toBeCloseTo(1, 5);
    expect(timeDecay(NOW - 70 * DAY, 7, NOW)).toBeLessThan(0.01);
    expect(timeDecay(0, 7, NOW)).toBe(0);
  });

  test("normalizeScores handles constant arrays", () => {
    expect(normalizeScores([5, 5, 5])).toEqual([0.5, 0.5, 0.5]);
    expect(normalizeScores([0, 10])).toEqual([0, 1]);
    expect(normalizeScores([])).toEqual([]);
  });
});

describe("diversity", () => {
  test("avoids runs of the same author", () => {
    const ranked = [
      { author: "a", score: 100 },
      { author: "a", score: 99 },
      { author: "a", score: 98 },
      { author: "b", score: 50 },
    ];
    const result = diversifyRanked(ranked, { maxPerAuthor: 2, penalty: 15 });
    expect(result[0].author).toBe("a");
    // The 3rd "a" is pushed after "b" because of the hard cap.
    expect(result[1].author).toBe("a");
    expect(result[2].author).toBe("b");
  });

  test("diversityRatio counts distinct values", () => {
    expect(diversityRatio([1, 1, 2, 3], (x) => x)).toBeCloseTo(0.75);
    expect(diversityRatio([], (x) => x)).toBe(0);
  });
});

describe("trend detection", () => {
  const make = (content, posterId, ageDays) => ({
    content,
    posterId,
    createdAt: NOW - ageDays * DAY,
  });

  test("detects an emerging trend and ignores a single-author spike", () => {
    const posts = [
      // #new: many authors, all in the last hours
      make("hello #new", "u1", 0.1),
      make("again #new", "u2", 0.2),
      make("yes #new", "u3", 0.3),
      make("more #new", "u4", 0.4),
      // #spam: one author posting a lot
      ...Array.from({ length: 8 }, () => make("buy #spam", "u1", 0.2)),
    ];
    const trends = detectTrends(posts, { now: NOW });
    const newTrend = trends.find((t) => t.term === "new");
    const spam = trends.find((t) => t.term === "spam");
    expect(newTrend).toBeTruthy();
    expect(newTrend.status).toBe("emerging");
    expect(newTrend.authors).toBe(4);
    expect(newTrend.reliable).toBe(true);
    expect(spam.anomaly).toBe(true);
    expect(spam.reliable).toBe(false);
  });

  test("ignores posts older than the window", () => {
    const trends = detectTrends([make("#old", "u1", 30), make("#old", "u2", 31)], {
      now: NOW,
      windowDays: 7,
    });
    expect(trends).toEqual([]);
  });
});

describe("predictions", () => {
  test("fits a perfect line and projects it", () => {
    const points = [
      { t: NOW - 2 * DAY, v: 10 },
      { t: NOW - DAY, v: 20 },
      { t: NOW, v: 30 },
    ];
    const fit = fitLinear(points);
    expect(fit.ok).toBe(true);
    expect(fit.rmse).toBeCloseTo(0, 6);
    const projection = projectLinear(points, 7, NOW);
    expect(projection.value).toBeCloseTo(100, 0);
    expect(projection.uncertainty).toBeCloseTo(0, 0);
    expect(projection.method).toBe("linear-regression");
  });

  test("refuses to predict without enough data", () => {
    const result = projectLinear([{ t: NOW, v: 4 }], 7, NOW);
    expect(result.value).toBeNull();
    expect(result.reason).toBe("not-enough-data");
  });

  test("dailySeries groups events per day", () => {
    const series = dailySeries([
      { at: NOW, value: 2 },
      { at: NOW + 100, value: 3 },
      { at: NOW - DAY, value: 1 },
    ]);
    expect(series.length).toBe(2);
    expect(series[series.length - 1].v).toBe(5);
  });
});

describe("evaluation metrics", () => {
  test("precision@k / recall@k", () => {
    const rec = ["a", "b", "c", "d"];
    const rel = ["b", "d", "z"];
    expect(precisionAtK(rec, rel, 2)).toBe(0.5);
    expect(recallAtK(rec, rel, 4)).toBeCloseTo(2 / 3);
  });

  test("nDCG@k is 1 for the ideal order and lower otherwise", () => {
    const relevance = { a: 3, b: 2, c: 1 };
    expect(ndcgAtK(["a", "b", "c"], relevance, 3)).toBeCloseTo(1, 6);
    expect(ndcgAtK(["c", "b", "a"], relevance, 3)).toBeLessThan(1);
  });

  test("MRR and MAE", () => {
    expect(meanReciprocalRank([[false, true], [true]])).toBeCloseTo(0.75);
    expect(meanAbsoluteError([10, 20], [12, 18])).toBe(2);
    expect(meanAbsoluteError([10], [null])).toBeNull();
  });
});
