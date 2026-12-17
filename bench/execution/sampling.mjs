// Run after building core: node bench/execution/sampling.mjs
// Compare the fixed mark target against a finer requirement: each occupied
// drawing column retains its own extrema. A budgeted bucket may span columns.
import assert from 'node:assert/strict';
import { prepareDenseData } from 'vizfootprint/dense';
import { source } from '../source.mjs';

// Same unzoomed trace as vizfootprint-demo/web/site/recipes/execution/series.ts.
function demoTrace() {
  const count = 100_000;
  const rows = Array.from({ length: count }, (_, x) => {
    const t = x / count;
    const y = t > 0.63 && t < 0.67 ? null
      : 46 + Math.sin(t * 22) * 16 + Math.sin(x * 0.1) * 4 + Math.cos(t * 125) * 4 + (x === 0.45 * count ? 56 : 0);
    return { id: 'm' + x, x, y };
  });
  const data = prepareDenseData({ version: 1, rows });
  const options = { kind: 'line', width: 960, height: 252 };
  const budget = data.plot({ ...options, sampling: 'bucket-envelope', budget: 600 });
  const pixel = data.plot({ ...options, sampling: 'm4-pixel' });
  assert.equal(pixel.summary.gaps, budget.summary.gaps);
  return { count, width: options.width, gaps: budget.summary.gaps, budget: 600,
    bucketMarks: budget.points.length, pixelMarks: pixel.points.length };
}

// Match src/dense/m4Pixel.test.ts. Determine extrema from source observations
// and the six-pixel inset independently of either sampler and its projection.
function columnCases() {
  let seed = 3;
  const rows = Array.from({ length: 20_000 }, (_, x) => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return { id: String(x), x, y: Math.sin(x / 50) + (seed / 2 ** 32 < 0.002 ? 5 : 0) };
  });
  const data = prepareDenseData({ version: 1, rows });
  return [[0, 19999], [-80, 20015]].map(([left, right]) => {
    const columns = new Map();
    for (const row of rows) {
      const projected = 6 + 628 * ((row.x - left) / (right - left));
      const column = Math.min(633, Math.floor(projected));
      const pair = columns.get(column) ?? [row, row];
      if (row.y < pair[0].y) pair[0] = row;
      if (row.y > pair[1].y) pair[1] = row;
      columns.set(column, pair);
    }
    const xRange = [left, right];
    function compare(sampling) {
      const plot = data.plot({ kind: 'line', width: 640, height: 60, sampling, xRange });
      const drawn = new Set(plot.points.map(point => point.id));
      let missingColumns = 0, missingExtrema = 0;
      for (const pair of columns.values()) {
        const absent = pair.filter(row => !drawn.has(row.id)).length;
        if (absent) missingColumns++;
        missingExtrema += absent;
      }
      return { missingColumns, missingExtrema };
    }
    return { xRange, columns: columns.size, bucket: compare('bucket-envelope'), pixel: compare('m4-pixel') };
  });
}

const result = { demo: demoTrace(), columns: columnCases() };
assert.deepEqual(result.demo, {
  count: 100_000, width: 960, gaps: 3_999, budget: 600, bucketMarks: 581, pixelMarks: 3_538,
});
assert.deepEqual(result.columns.map(({ columns, bucket, pixel }) =>
  [columns, bucket.missingColumns, bucket.missingExtrema, pixel.missingColumns, pixel.missingExtrema]),
  [[628, 619, 1081, 0, 0], [626, 616, 1074, 0, 0]]);
console.log(JSON.stringify({ ...source, ...result }));
