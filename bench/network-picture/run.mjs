/**
 * NETWORK PICTURE BENCH CLI: `node bench/network-picture/run.mjs [outDir]` (`npm run bench:network-picture`).
 *
 * Bundles `bench-entry.ts` with esbuild, runs it in a child node with
 * --expose-gc, removes the bundle, and writes `results.json` and `table.md`
 * to outDir (default: this folder). `head` is the commit that was measured,
 * with `+dirty` when `src/network` or `src/interaction` differs from it.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outDir = process.argv[2] ?? here;
const bundle = path.join(here, 'network-picture.bundle.mjs');
mkdirSync(outDir, { recursive: true });

await esbuild.build({ entryPoints: [path.join(here, 'bench-entry.ts')], bundle: true, outfile: bundle, format: 'esm', platform: 'node', target: 'node22' });
const child = spawnSync(process.execPath, ['--expose-gc', bundle], { stdio: ['ignore', 'pipe', 'inherit'] });
rmSync(bundle);
if (child.status !== 0) process.exit(child.status ?? 1);

const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout.trim();
const head = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', 'src/network', 'src/interaction') ? '+dirty' : '');
const results = { head, ranAt: new Date().toISOString(), ...JSON.parse(child.stdout.toString()) };
writeFileSync(path.join(outDir, 'results.json'), `${JSON.stringify(results, null, 1)}\n`);

const table = [
  `# Network picture bench: ${results.head}, node ${results.node}, ${results.ranAt}`, '',
  '| network | what | median ms | p95 ms | n |', '|---|---|---|---|---|',
  ...results.measures.map((m) => `| ${m.size} | ${m.arm} | ${m.median.toFixed(3)} | ${m.p95.toFixed(3)} | ${m.n} |`), '',
  '| network, lines going around | edges drawn | no room | still behind a node | nodes overlapping |', '|---|---|---|---|---|',
  ...results.counts.map((c) => `| ${c.size} | ${c.drawn} | ${c.edgesWithoutRoom} | ${c.edgesBehindNodes} | ${c.nodesOverlapping} |`), '',
].join('\n');
writeFileSync(path.join(outDir, 'table.md'), table);
console.log(table);
