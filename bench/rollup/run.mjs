/**
 * `npm run bench:rollup`: bundle `bench-entry.ts`, run it in a child node,
 * write `results.json` and `table.md` beside this file (or into the folder
 * named as the first argument). Dead controls exit 3.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] ?? here;
const work = mkdtempSync(path.join(tmpdir(), 'rollup-bench-'));
const n = (value) => value.toLocaleString('en-US');

const pageOf = ({ node, platform, cpu, generatedAt, reps, controls, rows }) => `${[
  `node ${node} · ${platform} · ${cpu} · ${generatedAt}`,
  '',
  `One act through a session, from asking to landed. Medians and the longest of ${reps} runs after one warm-up.`,
  '',
  controls.live
    ? `Controls: a block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms, and ten times the rows cost more.`
    : `**CONTROL FAILED. Every number below is void.** A block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms; ten times the rows cost more: ${controls.grows ? 'yes' : 'no'}.`,
  '',
  '| rows read | rows written | columns landed | rows tied | median | longest |',
  '|---:|---:|---:|---:|---:|---:|',
  ...rows.map((r) => `| ${n(r.loans)} | ${n(r.books)} | ${r.measures} | ${n(r.tied)} | ${n(r.medianMs)} ms | ${n(r.maxMs)} ms |`),
].join('\n')}\n`;

try {
  const bundle = path.join(work, 'rollup.mjs');
  await esbuild.build({ entryPoints: [path.join(here, 'bench-entry.ts')], bundle: true, outfile: bundle, format: 'esm', platform: 'node', target: 'node22', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
  const child = spawnSync(process.execPath, [bundle], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 16 * 1024 * 1024 });
  if (child.status !== 0) throw new Error(`the bench stopped: ${child.signal ?? child.error?.message ?? `exit ${child.status}`}`);
  const json = { generatedAt: new Date().toISOString(), ...JSON.parse(child.stdout.toString()) };
  writeFileSync(path.join(outDir, 'results.json'), `${JSON.stringify(json, null, 1)}\n`);
  const page = pageOf(json);
  writeFileSync(path.join(outDir, 'table.md'), page);
  console.log(page);
  if (!json.controls.live) process.exitCode = 3;
} finally {
  rmSync(work, { recursive: true, force: true });
}
