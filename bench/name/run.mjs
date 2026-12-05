/**
 * NAME BENCH CLI — `node bench/name/run.mjs [outDir]` (`npm run bench:name`).
 *
 * Bundles `bench-entry.ts` with esbuild (the trick every runner in this folder
 * uses), runs it in a child node, and writes `results.json` + `table.md` to
 * outDir (default: this folder). The bundle stays in THIS folder
 * (`name-bench.bundle.mjs`, gitignored by the root `.gitignore`'s bundle rule).
 *
 * `head` is stamped from a READ-ONLY `git rev-parse`, with `+dirty` when
 * `src/name` or `bench/name/bench-entry.ts` differs from it: a number is quotable only
 * against the code that produced it.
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

const bundle = path.join(here, 'name-bench.bundle.mjs');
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
const dirty = git(['status', '--porcelain', 'src/name', 'bench/name/bench-entry.ts']).length > 0 ? '+dirty' : '';

const child = spawnSync(process.execPath, ['--max-old-space-size=4096', bundle], {
  env: process.env,
  stdio: ['ignore', 'pipe', 'inherit'],
  maxBuffer: 16 * 1024 * 1024,
});
if (child.status !== 0) {
  console.error(`bench exited ${child.status}`);
  process.exit(child.status ?? 1);
}

const json = { head: `${head}${dirty}`, ranAt: new Date().toISOString(), ...JSON.parse(child.stdout.toString()) };
writeFileSync(path.join(outDir, 'results.json'), `${JSON.stringify(json, null, 1)}\n`);

const ms = (x) => (x < 0.1 ? x.toFixed(4) : x < 10 ? x.toFixed(3) : x.toFixed(1));
const mbps = (m) => ((m.utf8Bytes / 1048576) / (m.median / 1000)).toFixed(0);
const lines = [
  `# name bench — ${json.head}, node ${json.node}, ${json.platform}, ${json.ranAt}`,
  '',
  'Wall time of one call over the whole content, ms (median, max over n). A shared machine moves these by up to 1.5x between runs.',
  '',
  '| size | shape | arm | median | max | MB/s | n |',
  '|---|---|---|---|---|---|---|',
  ...json.measures.map((m) => `| ${m.size} | ${m.shape} | ${m.arm} | ${ms(m.median)} | ${ms(m.max)} | ${mbps(m)} | ${m.n} |`),
  '',
];
const table = lines.join('\n');
writeFileSync(path.join(outDir, 'table.md'), table);
console.log(table);
