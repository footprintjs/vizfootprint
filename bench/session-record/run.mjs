/**
 * SESSION RECORD BENCH CLI: `node bench/session-record/run.mjs [outDir]` (`npm run bench:session-record`).
 *
 * Bundles `bench-entry.ts` with esbuild, runs it in a child node with --expose-gc, and writes `results.json` + `table.md` to outDir
 * (default: this folder). The bundle stays in this folder (`session-record-bench.bundle.mjs`, which git ignores).
 *
 * `head` is stamped from a READ-ONLY `git rev-parse`, with `+dirty` when the code measured differs from it: a number is quotable only
 * against the code that produced it.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outDir = process.argv[2] ?? here;
mkdirSync(outDir, { recursive: true });

const bundle = path.join(here, 'session-record-bench.bundle.mjs');
await esbuild.build({ entryPoints: [path.join(here, 'bench-entry.ts')], bundle: true, outfile: bundle, format: 'esm', platform: 'node', target: 'node22', packages: 'external', sourcemap: 'inline' });

const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout.trim();
const head = git(['rev-parse', '--short', 'HEAD']);
const dirty = git(['status', '--porcelain', 'src', 'bench/session-record/bench-entry.ts']).length > 0 ? '+dirty' : '';

const child = spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=4096', bundle], { env: process.env, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 16 * 1024 * 1024 });
if (child.status !== 0) {
  console.error(`bench exited ${child.status}`);
  process.exit(child.status ?? 1);
}

const { version: foottrace } = JSON.parse(readFileSync(path.join(root, 'node_modules/foottrace/package.json'), 'utf8'));
const machine = `${cpus()[0]?.model ?? 'unknown cpu'}, ${cpus().length} cores, ${process.platform} ${process.arch}`;
const json = { head: `${head}${dirty}`, ranAt: new Date().toISOString(), machine, foottrace, ...JSON.parse(child.stdout.toString()) };
writeFileSync(path.join(outDir, 'results.json'), `${JSON.stringify(json, null, 1)}\n`);

/** The MAX under 20 samples, the p95 above it (`bench/step0-wasm/measure.ts` · `spreadOf`, restated for the table only). */
const spread = (m) => (m.n < 20 ? `max ${m.max.toFixed(1)}` : `p95 ${m.p95.toFixed(1)}`);
const namesOf = (m) => json.names.find(({ steps, ownNames }) => steps === m.rows && ownNames === m.arm.startsWith('new names'))?.names ?? '—';
const table = [
  `# session-record bench — ${json.head}, foottrace ${foottrace}, node ${json.node}, ${machine}, ${json.ranAt}`,
  '',
  'Milliseconds. One machine, one run: a ratio between two rows is the finding, not an absolute number. “Names” is how many keys the steps wrote.',
  '',
  '| path | names | arm | median | spread | n |',
  '|---|---|---|---|---|---|',
  ...json.measures.map((m) => `| ${m.size} | ${namesOf(m).toLocaleString('en-US')} | ${m.arm} | ${m.median.toFixed(1)} | ${spread(m)} | ${m.n} |`),
  '',
].join('\n');
writeFileSync(path.join(outDir, 'table.md'), table);
console.log(table);
