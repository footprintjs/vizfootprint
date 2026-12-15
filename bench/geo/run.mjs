import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import { counts } from './counts.mjs';
import { svg } from './svg.mjs';

if (process.env.NODE_ENV !== 'production') throw new Error('Set NODE_ENV=production before starting the benchmark');

async function sample(run, check) {
  check(await run());
  const ms = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    const result = await run();
    ms.push(Number((performance.now() - start).toFixed(3)));
    check(result);
  }
  return { ms, medianMs: [...ms].sort((a, b) => a - b)[1] };
}

const report = {
  node: process.version, platform: process.platform, cpu: cpus()[0].model,
  note: 'Synthetic inputs, one warm-up and three measured reads. Local SQLite models a server. Static SVG excludes browser layout and paint.',
  counts: [], svg: [],
};
for (const size of [10_000, 300_000, 1_000_000]) report.counts.push(await counts(size, sample));
for (const [regions, steps] of [[100, 4], [1000, 4], [4096, 4], [1000, 64], [1000, 256]]) {
  report.svg.push(await svg(regions, steps, sample));
}
console.log(JSON.stringify(report, null, 2));
