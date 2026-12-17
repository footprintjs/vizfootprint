// Read raw runner output directly, including the distinct selection and stream formats.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const date = process.argv[2] ?? '2026-12-17';
assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
let revision;
function read(prefix) {
  const filename = new URL(prefix + date + '.jsonl', import.meta.url);
  return readFileSync(filename, 'utf8')
    .trim()
    .split('\n')
    .map((line) => {
      const row = JSON.parse(line);
      revision ??= row.commit;
      assert.match(row.commit, /^[a-f0-9]{40}$/);
      assert.equal(row.commit, revision, filename.pathname + ' uses a different commit');
      assert.equal(row.dirty, false, filename.pathname + ' used a dirty checkout');
      return row;
    });
}
function median(values) {
  assert(values.length && values.every(Number.isFinite));
  const ordered = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
}

for (const [name, prefix] of [
  ['compute', 'results/'],
  ['paint', '../offscreen/results/'],
]) {
  const [{ repeats }, ...batches] = read(prefix);
  assert(batches.length && repeats > 0);
  for (const { n, mode, workload, samples, medians, verified } of batches) {
    assert.equal(samples.length, repeats);
    if (name === 'paint') assert(verified.equalPixels && verified.retainedFocus);
    const times = {};
    for (const [field, expected] of Object.entries(medians)) {
      const measured = median(samples.map((row) => row[field]));
      assert(Math.abs(measured - expected) < 1e-6, field + ' median mismatch');
      times[field] = measured.toFixed(1);
    }
    console.log(name, n, workload, mode, times);
  }
}
const [config, theme, gesture, ...picks] = read('results/selection-');
assert.equal(theme.resources.retained, 6);
assert.equal(gesture.stalePicks, 0);
assert.equal(picks.length, 6);
for (const row of picks) {
  assert(row.painted && row.keyboard && row.surface === row.requested);
  assert.equal(row.samples.length, config.measured);
  assert.equal(median(row.samples), row.median);
  console.log('select', row.surface, row.redraw ? 'redraw' : 'overlay', row.median.toFixed(1));
}
const [, ...streams] = read('results/stream-');
assert.equal(streams.length, 4);
for (const { renderer, width, samples } of streams) {
  assert.equal(samples.length, 20);
  assert(samples.every((s) => s.drawn === samples[0].drawn));
  const time = (field) => median(samples.map((s) => s[field])).toFixed(2);
  console.log('live', renderer, width, samples[0].drawn, time('prepare'), time('total'));
}

const searches = read('../interaction/results/');
assert.equal(searches.length, 192);
for (const row of searches.filter(r => r.strategy === 'auto')) {
  assert.deepEqual(row.visits, { [row.count < 512 ? 'scan' : 'kd-tree']: 51 });
}
const stress = read('../interaction/results/mixed-');
assert.equal(stress.length, 18);
for (const row of stress) {
  assert.equal(row.samples.length, 5);
  console.log('mixed', row.query, row.start, row.strategy, median(row.samples.map(s => s.totalMs)).toFixed(1));
}
assert.equal(read('resources/results/').length, 8);
assert.equal(read('results/sampling-').length, 1);
assert.equal(read('results/duckdb-').length, 1);
console.log('Verified source', revision);
