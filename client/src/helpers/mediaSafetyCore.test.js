import { analyzePixels } from "./mediaSafetyCore";

// Builds a fake RGBA image from a per-pixel painter.
const makeImage = (w, h, painter) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = painter(x, y);
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { data, width: w, height: h };
};

describe("analyzePixels", () => {
  test("a dark blue picture is safe", () => {
    expect(
      analyzePixels(makeImage(120, 80, () => [40, 60, 120])).verdict
    ).toBe("safe");
  });

  test("a green/brown landscape is not mistaken for skin", () => {
    const image = makeImage(120, 80, (x, y) =>
      y < 40 ? [120, 160, 90] : [90, 70, 40]
    );
    expect(analyzePixels(image).verdict).toBe("safe");
  });

  test("a small skin area (face) stays safe", () => {
    const image = makeImage(120, 80, (x) =>
      x < 12 ? [210, 160, 130] : [50, 50, 50]
    );
    expect(analyzePixels(image).verdict).toBe("safe");
  });

  test("a moderate skin area is doubtful (review)", () => {
    const image = makeImage(120, 80, (x) =>
      x < 30 ? [210, 160, 130] : [40, 40, 40]
    );
    expect(analyzePixels(image).verdict).toBe("review");
  });

  test("a large skin area is sensitive", () => {
    expect(
      analyzePixels(makeImage(120, 80, () => [210, 160, 130])).verdict
    ).toBe("sensitive");
  });

  test("a large red area is sensitive (gore)", () => {
    const result = analyzePixels(makeImage(120, 80, () => [150, 20, 20]));
    expect(result.verdict).toBe("sensitive");
    expect(result.goreScore).toBeGreaterThan(0.9);
  });

  test("a fully transparent picture is safe", () => {
    expect(analyzePixels(makeImage(120, 80, () => [0, 0, 0, 0])).verdict).toBe(
      "safe"
    );
  });

  test("tiny pictures are skipped", () => {
    const result = analyzePixels(makeImage(16, 16, () => [210, 160, 130]));
    expect(result.verdict).toBe("safe");
    expect(result.skipped).toBe(true);
  });
});
