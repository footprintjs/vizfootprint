// After npm run build, run node bench/interaction/run.mjs [point-count].
import { deepEqual, ok } from 'node:assert/strict';
import { createPointIndex } from 'vizfootprint/interaction';

const count = Number(process.argv[2] ?? 32768);
ok(Number.isSafeInteger(count) && count > 0 && count <= 1_000_000);
let seed = 192401;
const value = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
const points = Array.from({ length: count }, () => ({ x: value(), y: value() }));
const targets = Array.from({ length: 51 }, () => ({ x: value() * .4 + .3, y: value() * .4 + .3 }));
const box = r => (index, { x, y }) => index.box({ left: x-r, right: x+r, top: y-r, bottom: y+r });
const queries = {
  nearest: (index, at) => index.nearest(at),
  box01: box(.05), box25: box(.25),
  radius: (index, at) => index.radius(at, .05),
  lasso: (index, { x, y }) => index.lasso([{ x, y }, { x: x+.1, y }, { x, y: y+.1 }]),
};

for (const distribution of ['uniform', 'clustered']) {
  if (distribution === 'clustered') {
    for (const point of points.slice(0, Math.floor(count * .8))) {
      point.x = .49 + point.x * .02;
      point.y = .49 + point.y * .02;
    }
  }
  const scan = createPointIndex(points, { strategy: 'scan' });
  for (const [query, run] of Object.entries(queries)) {
    const reference = targets.map(at => run(scan, at));
    for (const strategy of ['scan', 'auto', 'grid', 'kd-tree']) {
      const start = performance.now();
      const index = createPointIndex(points, { strategy });
      const first = run(index, targets[0]);
      const firstMs = performance.now() - start;
      deepEqual(first, reference[0]);
      const timings = [];
      for (let i = 1; i < targets.length; i++) {
        const start = performance.now();
        const actual = run(index, targets[i]);
        timings.push(performance.now() - start);
        deepEqual(actual, reference[i]);
      }
      timings.sort((a,b) => a-b);
      const medianMs = (timings[24] + timings[25]) / 2;
      console.log(JSON.stringify({ node:process.version, count, distribution, query, strategy, firstMs, medianMs }));
    }
  }
}
