// @example Query a dense line in Node and keep a gap between runs.
import assert from 'node:assert/strict';

const { prepareDenseData } = await import('vizfootprint/dense');
const rows = [10, 14, null, 9].map((y, x) => ({ id: String(x), x, y }));
const data = prepareDenseData({ version: 1, rows });
const plot = data.plot({ width: 320, height: 140, kind: 'line', sampling: 'm4-pixel' });

assert.equal(plot.summary.runs, 2);
assert.equal(plot.mark('2'), undefined);
assert.equal(data.row('2').y, null);
assert.deepEqual(plot.nearest(plot.mark('1')), ['1']);
console.log(plot.summary);
