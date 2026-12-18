// Recompute the follow-up page's medians and reject incomplete or mixed source sets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const date = process.argv[2] ?? '2026-12-18';
assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
let source;
function read(prefix) {
  const path = new URL(prefix + date + '.jsonl', import.meta.url);
  const rows = readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  for (const row of rows) {
    source ??= row.commit;
    assert.match(source, /^[a-f0-9]{40}$/);
    assert.equal(row.commit, source);
    assert.equal(row.dirty, false);
  }
  return rows;
}
function median(values) {
  assert(values.length % 2 && values.every(v => Number.isFinite(v) && v >= 0));
  return Number(values.sort((a, b) => a - b)[values.length >> 1].toFixed(4));
}
const [browser, ...runs] = read('results/input-');
const [sql] = read('results/duckdb-');
assert.deepEqual(sql.busy, ['backend-busy', 'backend-busy']);
assert.equal(sql.workersClosed, 1);
assert.deepEqual(sql.values, [17, 0, 17]);
assert.equal(runs.length, 4 * browser.passes);
for (const mode of ['inline', 'sliced', 'direct', 'worker']) {
  const rows = runs.filter(r => (r.mode ?? r.strategy) === mode);
  assert.equal(rows.length, browser.passes);
  const times = {};
  for (const key of Object.keys(rows[0]).filter(k => k.endsWith('Ms'))) {
    times[key] = median(rows.flatMap(row => row[key]));
  }
  if (rows[0].workload === 'input') times.during = rows.filter(r => r.handledMs < r.totalMs).length;
  else assert(rows.every(r => r.n === 100_000 && r.repeatMs.length === 7));
  if (mode === 'worker') assert(rows.every(r => r.bytesIn === 1_600_000 && r.bytesOut === 2_000_004));
  console.log(mode, JSON.stringify(times));
}
const [node, ...points] = read('../interaction/results/regions-');
assert.equal(node.processor, browser.processor);
assert.equal(points.length, node.passes * 18);
for (const n of [511, 512, 200_000]) {
  for (const distribution of ['scattered', 'clustered']) {
    for (const strategy of ['scan', 'auto', 'kd-tree']) {
      const rows = points.filter(r => r.n === n && r.distribution === distribution && r.strategy === strategy);
      assert.equal(rows.length, node.passes);
      const times = {};
      assert.equal(Object.keys(rows[0].samples).length, 11);
      for (const name of Object.keys(rows[0].samples)) {
        const samples = rows.map(row => row.samples[name]);
        assert(samples.every(s => s.hits === samples[0].hits && s.repeatMs.length === node.repeats));
        if (name === 'tap') assert.equal(samples[0].hits, 2);
        times[name] = {
          build: median(samples.map(s => s.buildMs)),
          cold: median(samples.map(s => s.buildMs + s.firstMs)),
          repeat: median(samples.flatMap(s => s.repeatMs)),
        };
      }
      console.log(n, distribution, strategy, JSON.stringify(times));
    }
  }
}
console.log('Verified source', source);
