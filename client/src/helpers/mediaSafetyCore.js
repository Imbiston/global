// Pure pixel analysis for media safety (no browser/Firebase dependency, so
// it can also be tested outside the app).
//
// Heuristic: large skin-colored regions (possible nudity) and large
// saturated red areas (possible gore).

const GRID = 8; // 8x8 cells used to find the largest skin region

// Thresholds (0..1). Tune here.
export const THRESHOLDS = {
  sensitiveSkin: 0.32, // blur above this
  reviewSkin: 0.16, // report only
  sensitiveGore: 0.18,
  reviewGore: 0.08,
  minSize: 64, // ignore tiny images (icons, avatars)
};

const isSkinColor = (r, g, b) => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const rgbRule =
    r > 95 &&
    g > 40 &&
    b > 20 &&
    max - min > 15 &&
    Math.abs(r - g) > 15 &&
    r > g &&
    r > b;
  // YCbCr skin range (robust to lighting), with a minimum brightness so
  // dark browns (wood, soil) are not mistaken for skin.
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const brightness = (r + g + b) / 3;
  const ycbcrRule =
    brightness >= 80 &&
    r > 60 &&
    cr >= 133 &&
    cr <= 183 &&
    cb >= 77 &&
    cb <= 130;
  return rgbRule || ycbcrRule;
};

// Blood / gore: strongly red, low green and blue.
const isGoreColor = (r, g, b) => r > 90 && r > g * 1.7 && r > b * 1.7 && g < 95;

// Largest connected region of "hot" cells, as a fraction of the whole area.
const largestRegion = (hot) => {
  const seen = new Set();
  let best = 0;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const key = y * GRID + x;
      if (!hot[key] || seen.has(key)) continue;
      let area = 0;
      const queue = [[x, y]];
      seen.add(key);
      while (queue.length) {
        const [cx, cy] = queue.pop();
        area += 1;
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].forEach(([dx, dy]) => {
          const nx = cx + dx;
          const ny = cy + dy;
          const nk = ny * GRID + nx;
          if (
            nx >= 0 &&
            ny >= 0 &&
            nx < GRID &&
            ny < GRID &&
            hot[nk] &&
            !seen.has(nk)
          ) {
            seen.add(nk);
            queue.push([nx, ny]);
          }
        });
      }
      best = Math.max(best, area);
    }
  }
  return best / (GRID * GRID);
};

// data: RGBA Uint8ClampedArray (from canvas getImageData).
// Returns { verdict: "safe"|"review"|"sensitive", nudityScore, goreScore }.
export const analyzePixels = ({ data, width, height }) => {
  const cw = width;
  const ch = height;
  if (!data || !cw || !ch || Math.min(cw, ch) < THRESHOLDS.minSize) {
    return { verdict: "safe", nudityScore: 0, goreScore: 0, skipped: true };
  }

  const cellTotal = Array(GRID * GRID).fill(0);
  const cellSkin = Array(GRID * GRID).fill(0);
  let gorePixels = 0;
  let total = 0;

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y * cw + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 40) continue;
      total += 1;
      const cell =
        Math.min(GRID - 1, Math.floor((y / ch) * GRID)) * GRID +
        Math.min(GRID - 1, Math.floor((x / cw) * GRID));
      cellTotal[cell] += 1;
      if (isSkinColor(r, g, b)) cellSkin[cell] += 1;
      if (isGoreColor(r, g, b)) gorePixels += 1;
    }
  }

  if (!total) return { verdict: "safe", nudityScore: 0, goreScore: 0 };

  const hot = {};
  cellTotal.forEach((count, i) => {
    if (count > 0 && cellSkin[i] / count > 0.55) hot[i] = true;
  });

  const nudityScore = largestRegion(hot);
  const goreScore = gorePixels / total;

  let verdict = "safe";
  if (
    nudityScore >= THRESHOLDS.sensitiveSkin ||
    goreScore >= THRESHOLDS.sensitiveGore
  ) {
    verdict = "sensitive";
  } else if (
    nudityScore >= THRESHOLDS.reviewSkin ||
    goreScore >= THRESHOLDS.reviewGore
  ) {
    verdict = "review";
  }

  return { verdict, nudityScore, goreScore };
};
