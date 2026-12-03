/**
 * ROW-COUNT BENCH CLI — `node bench/row-count/run.mjs [outDir]` (`npm run bench:row-count`).
 *
 * Bundles `bench-entry.ts` with esbuild (the trick every runner in this folder
 * uses; the bundle `row-count-bench.bundle.mjs` stays here, gitignored by the
 * root `.gitignore`'s bundle rule), runs it in a child node with --expose-gc,
 * and writes `results.json` + `table.md` to outDir (default: this folder).
 *
 * `head` is stamped from a READ-ONLY `git rev-parse`, with `+dirty` when the
 * session source differs from it: a number is quotable only against the code
 * that produced it.
 *
 * ROW_COUNT_REPS_1K / ROW_COUNT_REPS_100K override the repetition budgets.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outDir = process.argv[2] ?? here;
mkdirSync(outDir, { recursive: true });

const bundle = path.join(here, 'row-count-bench.bundle.mjs');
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
const dirty = git(['status', '--porcelain', 'src/session']).length > 0 ? '+dirty' : '';

const child = spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=4096', bundle], {
  env: process.env,
  stdio: ['ignore', 'pipe', 'inherit'],
  maxBuffer: 16 * 1024 * 1024,
});
if (child.status !== 0) {
  console.error(`bench exited ${child.status}`);
  process.exit(child.status ?? 1);
}

const json = { head: `${head}${dirty}`, ranAt: new Date().toISOString(), ...JSON.parse(child.stdout.toString()) };
writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(json, null, 1));

/** The MAX under 20 samples, the p95 above it — `bench/step0-wasm/measure.ts` · `spreadOf`, restated for the table only. */
const spread = (m) => (m.n < 20 ? `max ${m.max.toFixed(2)}` : `p95 ${m.p95.toFixed(2)}`);
const ms = (x) => x.toFixed(2);
const lines = [
  `# row-count bench — ${json.head}, node ${json.node}, ${json.ranAt}`,
  '',
  'Milliseconds, the memory engine. One machine, one run: a ratio between two rows is the finding, not an absolute number.',
  '',
  '| rows | arm | median | spread | n |',
  '|---|---|---|---|---|',
  ...json.measures.map((m) => `| ${m.size} | ${m.arm} | ${ms(m.median)} | ${spread(m)} | ${m.n} |`),
];
const table = lines.join('\n');
writeFileSync(path.join(outDir, 'table.md'), `${table}\n`);
console.log(table);
