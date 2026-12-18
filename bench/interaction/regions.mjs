// Run from the built package root. Include both the first query on a new
// picture and later queries on that same picture. Check every result outside the timer.
import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { createPointIndex } from 'vizfootprint/interaction';
import { record } from '../source.mjs';

const passes = 5, repeats = 7;
record({ node: process.version, processor: cpus()[0].model, cores: cpus().length, passes, repeats });
const strategies = ['scan', 'auto', 'kd-tree'];
const box = (x, r) => ({ left: x-r, top: x-r, right: x+r, bottom: x+r });
const ring = (x, r) => [{ x: x-r, y: x-r }, { x: x+r, y: x-r }, { x: x+r, y: x+r }, { x: x-r, y: x+r }];
const queries = {
  tap: index => index.nearest({ x: .5, y: .5 }, { maxDistance: .012 }),
  nearest20: index => index.nearest({ x: .15, y: .15 }, { k: 20 }),
  smallBox: index => index.box(box(.15, .05)),
  clusterBox: index => index.box(box(.5, .02)),
  box06: index => index.box(box(.5, .125)),
  box12: index => index.box(box(.5, Math.sqrt(1/8)/2)),
  box25: index => index.box(box(.5, .25)),
  smallRadius: index => index.radius({ x: .15, y: .15 }, .05),
  largeRadius: index => index.radius({ x: .5, y: .5 }, .25),
  smallLasso: index => index.lasso(ring(.15, .05)),
  largeLasso: index => index.lasso(ring(.5, .25)),
};

for (const n of [511, 512, 200_000]) {
  for (const distribution of ['scattered', 'clustered']) {
    let seed = 192401;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
    const points = Array.from({ length: n }, (_, i) => {
      if (i < 2) return { x: .5, y: .5 };
      const value = () => distribution === 'clustered' && i % 5 ? .49 + random() * .02 : random();
      return { x: value(), y: value() };
    });
    const scan = createPointIndex(points, { strategy: 'scan' });
    const oracle = Object.entries(queries).map(([name, query]) => [name, query, query(scan)]);
    assert.deepEqual(oracle[0][2], [0, 1]);
    for (let pass = 0; pass < passes; pass++) {
      for (let step = 0; step < strategies.length; step++) {
        const strategy = strategies[(pass + step) % strategies.length];
        const samples = {};
        for (const [name, run, expected] of oracle) {
          const start = performance.now();
          const index = createPointIndex(points, { strategy });
          const buildMs = performance.now() - start;
          const timings = [];
          for (let i = 0; i <= repeats; i++) {
            const begin = performance.now();
            const result = run(index);
            timings.push(performance.now() - begin);
            assert.deepEqual(result, expected);
          }
          samples[name] = { hits: expected.length, buildMs, firstMs: timings[0], repeatMs: timings.slice(1) };
        }
        record({ n, distribution, pass, strategy, samples });
      }
    }
  }
}
