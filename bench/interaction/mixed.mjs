// A sparse opening gesture must never decide the cost of the rest of a session.
import assert from 'node:assert/strict';
import { createPointIndex } from 'vizfootprint/interaction';
import { record } from '../source.mjs';

const n = 200_000;
let state = 11;
const random = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
const dense = () => ({ x: .2 + random() * .02, y: .2 + random() * .02 });
const points = Array.from({ length: n }, (_, i) => i % 4 ? dense() : { x: random(), y: random() });
const follow = Array.from({ length: 300 }, dense);
const scan = createPointIndex(points, { strategy: 'scan' });
const queries = {
  nearest: (index, point) => index.nearest(point),
  nearest20: (index, point) => index.nearest(point, { k: 20 }),
  box: (index, { x, y }) => index.box({ left: x-.0001, right: x+.0001, top: y-.0001, bottom: y+.0001 }),
};
const starts = { sparse: [{ x: .5, y: .5 }, { x: .6, y: .6 }], dense: [dense(), dense()] };
for (const [query, run] of Object.entries(queries)) {
  const expected = follow.map(p => run(scan, p));
  for (const [start, initial] of Object.entries(starts)) {
    const prefix = initial.map(p => scan.nearest(p));
    for (const strategy of ['auto', 'kd-tree', 'grid']) {
      const samples = [];
      for (let i = 0; i < 5; i++) {
        const t = performance.now();
        const index = createPointIndex(points, { strategy });
        const opening = initial.map(p => index.nearest(p));
        const u = performance.now();
        const results = follow.map(p => run(index, p));
        const end = performance.now();
        assert.equal(index.lastStrategy, strategy === 'auto' ? 'kd-tree' : strategy);
        assert.deepEqual(opening, prefix);
        assert.deepEqual(results, expected);
        samples.push({ firstTwoMs: u - t, followMs: end - u, totalMs: end - t });
      }
      record({ node: process.version, n, start, query, strategy, queries: follow.length, samples });
    }
  }
}
