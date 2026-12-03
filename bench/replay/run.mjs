/**
 * REPLAY BENCH CLI — `node bench/replay/run.mjs [outDir]` (`npm run bench:replay`).
 *
 * Bundles `bench-entry.ts` with esbuild (`bench/via/run.mjs`'s way), runs it in
 * a child node with --expose-gc and a big heap, and writes `results.json` +
 * `table.md` to outDir (default: this folder). The bundle stays in THIS folder
 * (`replay-bench.bundle.mjs`, gitignored by the root bundle rule): the wasm
 * engine resolves DuckDB-WASM's files from the running module's location.
 *
 * `head` is stamped from a READ-ONLY `git rev-parse`, with `+dirty` when the
 * session, links or log source differs from it.
 *
 * REPLAY_REPS overrides the repetitions (default 7); REPLAY_ONLY runs one arm
 * (`engine:rows:relations:selections`, e.g. `memory:30000:5:300`);
 * REPLAY_NODE_ARGS adds node flags to the child (e.g. `--cpu-prof`).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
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
const json = { head: `${head}${dirty}`, ranAt: new Date().toISOString(), machine, ...JSON.parse(child.stdout.toString()) };
writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(json, null, 1));

/** The MAX under 20 samples, the p95 above it (`bench/step0-wasm/measure.ts` · `spreadOf`). */
const spread = (m) => (m.n < 20 ? `max ${m.max.toFixed(1)}` : `p95 ${m.p95.toFixed(1)}`);
const ms = (x) => x.toFixed(1);
const perSelection = (m) => {
  const s = Number(m.note?.split(':')[1]);
  return Number.isFinite(s) && s > 0 ? (m.median / s).toFixed(3) : '—';
};
const lines = [
  `# replay bench — ${json.head}, node ${json.node}, ${machine}, ${json.ranAt}`,
  '',
  '## One replay of a recorded session (ms): the selections travel R relations, and the control with none',
  '',
  '| engine | rows | arm | median | spread | per selection | n |',
  '|---|---|---|---|---|---|---|',
  ...json.measures.map((m) => `| ${m.engine} | ${m.size} | ${m.arm} | ${ms(m.median)} | ${spread(m)} | ${perSelection(m)} | ${m.n} |`),
  '',
  '## The live recording (ms, one sample): S dispatches that wrote the log, relations declared',
  '',
  '| engine | rows | relations | selections | S dispatches | per dispatch |',
  '|---|---|---|---|---|---|',
  ...json.live.map((l) => `| ${l.engine} | ${l.rows.toLocaleString('en-US')} | ${l.relations} | ${l.selections.toLocaleString('en-US')} | ${ms(l.recordMs)} | ${(l.recordMs / l.selections).toFixed(2)} |`),
  '',
  ...(json.failures.length > 0 ? ['## Failures (a failure is a measurement)', '', ...json.failures.map((f) => `- ${f.arm}: ${f.cause}`), ''] : []),
];
const table = lines.join('\n');
writeFileSync(path.join(outDir, 'table.md'), `${table}\n`);
console.log(table);
