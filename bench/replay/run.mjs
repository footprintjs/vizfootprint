/**
 * REPLAY BENCH CLI — `node bench/replay/run.mjs [outDir]` (`npm run bench:replay`).
 *
 * Bundles `bench-entry.ts` with esbuild (`bench/via/run.mjs`'s way), runs it in
 * a child node with --expose-gc and a big heap, and writes `results.json` +
 * `table.md` to outDir (default: this folder). The bundle stays in THIS folder
 * (`replay-bench.bundle.mjs`, gitignored by the root bundle rule): the wasm
 * engine resolves DuckDB-WASM's files from the running module's location.
 *
 * ONE FILE, SEVERAL TREES. A run is filed in `results.json` under
 * `runs[REPLAY_TREE]` (default: the head's short sha), beside the runs already
 * there, so the same bench run on three trees — the commit before a change,
 * main, the fix — reads side by side in `table.md`. A tree is named by its
 * `head`, stamped from a READ-ONLY `git rev-parse` with `+dirty` when the
 * session, links or log source differs from it.
 *
 * REPLAY_REPS overrides the repetitions (default 7); REPLAY_ONLY runs one arm
 * (`engine:rows:relations:selections`, e.g. `memory:30000:5:300`);
 * REPLAY_RECORD (`rows:relations:selections:reps`) times only the recording;
 * REPLAY_NODE_ARGS adds node flags to the child (e.g. `--cpu-prof`).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outDir = process.argv[2] ?? here;
mkdirSync(outDir, { recursive: true });

const bundle = path.join(here, 'replay-bench.bundle.mjs');
await esbuild.build({
  entryPoints: [path.join(here, 'bench-entry.ts')],
  bundle: true,
  outfile: bundle,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  packages: 'external',
  sourcemap: 'inline',
});

const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout.trim();
const head = git(['rev-parse', '--short', 'HEAD']);
const dirty = git(['status', '--porcelain', 'src/session', 'src/links', 'src/log']).length > 0 ? '+dirty' : '';

const extra = (process.env.REPLAY_NODE_ARGS ?? '').split(' ').filter(Boolean);
const child = spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=8192', ...extra, bundle], {
  env: process.env,
  stdio: ['ignore', 'pipe', 'inherit'],
  maxBuffer: 64 * 1024 * 1024,
});
if (child.status !== 0) {
  console.error(`bench exited ${child.status}`);
  process.exit(child.status ?? 1);
}

const machine = `${cpus()[0]?.model ?? 'unknown cpu'}, ${cpus().length} cores, ${process.platform} ${process.arch}`;
const run = { head: `${head}${dirty}`, ranAt: new Date().toISOString(), machine, ...JSON.parse(child.stdout.toString()) };
const tree = process.env.REPLAY_TREE ?? run.head;
const file = path.join(outDir, 'results.json');
const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const runs = { ...(kept.runs ?? {}) };
// a recording-only run joins the tree's full run instead of replacing it
runs[tree] = process.env.REPLAY_RECORD !== undefined && runs[tree] !== undefined ? { ...runs[tree], record: run } : process.env.REPLAY_RECORD !== undefined ? { record: run } : { ...run, ...(runs[tree]?.record ? { record: runs[tree].record } : {}) };
writeFileSync(file, JSON.stringify({ runs }, null, 1));

/** The MAX under 20 samples, the p95 above it (`bench/step0-wasm/measure.ts` · `spreadOf`). */
const spread = (m) => (m.n < 20 ? m.max : m.p95);
const cell = (m) => (m === undefined ? '—' : `${m.median.toFixed(1)} (${spread(m).toFixed(1)})`);
const trees = Object.keys(runs);
const keyOf = (m) => `${m.engine}|${m.size}|${m.arm}`;
const arms = [];
for (const t of trees) for (const m of [...(runs[t].measures ?? []), ...(runs[t].record?.measures ?? [])]) if (!m.arm.startsWith('control: 40 ms') && !arms.includes(keyOf(m))) arms.push(keyOf(m));
const find = (t, k) => [...(runs[t].measures ?? []), ...(runs[t].record?.measures ?? [])].find((m) => keyOf(m) === k);
const lines = [
  `# replay bench — median ms (spread: the max under 20 samples), side by side`,
  '',
  ...trees.map((t) => `- **${t}**: head ${runs[t].head ?? runs[t].record?.head}, node ${runs[t].node ?? runs[t].record?.node}, ${runs[t].machine ?? runs[t].record?.machine}, ${runs[t].ranAt ?? runs[t].record?.ranAt}; the 40 ms clock control read ${(runs[t].measures ?? runs[t].record?.measures ?? []).find((m) => m.arm.startsWith('control: 40 ms'))?.median.toFixed(1) ?? '—'} ms`),
  '',
  `| engine | rows | arm | ${trees.join(' | ')} | n |`,
  `|---|---|---|${trees.map(() => '---|').join('')}---|`,
  ...arms.map((k) => {
    const [engine, size, arm] = k.split('|');
    const ms = trees.map((t) => find(t, k));
    return `| ${engine} | ${size} | ${arm} | ${ms.map(cell).join(' | ')} | ${ms.map((m) => m?.n ?? '—').join('/')} |`;
  }),
  '',
  '## The live recording (ms, one sample per arm): the S dispatches that wrote each log, relations declared',
  '',
  `| engine | rows | relations | selections | ${trees.join(' | ')} |`,
  `|---|---|---|---|${trees.map(() => '---|').join('')}`,
  ...(runs[trees.find((t) => runs[t].live) ?? trees[0]].live ?? []).map((l) => {
    const same = (x) => x.engine === l.engine && x.rows === l.rows && x.relations === l.relations && x.selections === l.selections && x.distinct === l.distinct;
    return `| ${l.engine} | ${l.rows.toLocaleString('en-US')} | ${l.relations} | ${l.selections.toLocaleString('en-US')}${l.distinct ? ' distinct' : ''} | ${trees.map((t) => (runs[t].live ?? []).find(same)?.recordMs.toFixed(1) ?? '—').join(' | ')} |`;
  }),
  '',
  ...trees.flatMap((t) => ((runs[t].failures ?? []).length > 0 ? [`## Failures in ${t} (a failure is a measurement)`, '', ...runs[t].failures.map((f) => `- ${f.arm}: ${f.cause}`), ''] : [])),
];
const table = lines.join('\n');
writeFileSync(path.join(outDir, 'table.md'), `${table}\n`);
console.log(table);
