import { record } from '../source.mjs';
// After npm run build, run node bench/interaction/run.mjs [point-count] [nearest].
import { deepEqual, ok } from 'node:assert/strict';
import { createPointIndex } from 'vizfootprint/interaction';

const count = Number(process.argv[2] ?? 32768);
ok(Number.isSafeInteger(count) && count > 0 && count <= 1_000_000);
let seed = 192401;
const value = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
const points = Array.from({ length: count }, () => ({ x: value(), y: value() }));
const targets = Array.from({ length: 51 }, () => ({ x: value() * .4 + .3, y: value() * .4 + .3 }));
// Keep the same source positions as the cluster moves. A tap is centered on
// a mark with the equivalent of a 12-unit radius on a 1000-unit square.
const taps = targets.map(() => points[Math.floor(value() * count)]);
const box = r => (index, { x, y }) => index.box({ left: x-r, right: x+r, top: y-r, bottom: y+r });
const nearest = (index, at) => index.nearest(at);
const tap = (index, at) => index.nearest(at, { maxDistance: .012 });
const queries = process.argv[3] === 'nearest' ? {
  nearest, tap,
} : {
  nearest, tap,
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
    const probes = query === 'tap' ? taps : targets;
    const reference = probes.map(at => run(scan, at));
    for (const strategy of ['scan', 'auto', 'grid', 'kd-tree']) {
      const start = performance.now();
      const index = createPointIndex(points, { strategy });
      const first = run(index, probes[0]);
      const firstMs = performance.now() - start;
      const firstStrategy = index.lastStrategy;
      if (strategy === 'auto') deepEqual(firstStrategy, count < 512 ? 'scan' : 'kd-tree');
      deepEqual(first, reference[0]);
      const timings = [];
      const visits = { [firstStrategy]: 1 };
      let secondStrategy;
      for (let i = 1; i < probes.length; i++) {
        const start = performance.now();
        const actual = run(index, probes[i]);
        timings.push(performance.now() - start);
        visits[index.lastStrategy] = (visits[index.lastStrategy] ?? 0) + 1;
        if (i === 1) secondStrategy = index.lastStrategy;
        deepEqual(actual, reference[i]);
      }
      const secondMs = timings[0];
      const warmMs = timings.slice(1).sort((a,b) => a-b)[24];
      timings.sort((a,b) => a-b);
      const medianMs = (timings[24] + timings[25]) / 2;
      record({ node:process.version, count, distribution, query, strategy,
        firstStrategy, secondStrategy, firstMs, secondMs, warmMs, medianMs,
        visits, totalMs: firstMs + timings.reduce((sum, ms) => sum + ms, 0) });
    }
  }
}
