/**
 * `npm run bench:layered`: bundle `layered-entry.ts`, run it in a child node,
 * write `layered-results.json` and `layered-table.md` beside this file (or into
 * the folder named as the first argument). Dead controls exit 3.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { layeredTableOf } from './layered-table.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] ?? here;
const work = mkdtempSync(path.join(tmpdir(), 'layered-bench-'));
try {
  const bundle = path.join(work, 'layered.mjs');
  await esbuild.build({ entryPoints: [path.join(here, 'layered-entry.ts')], bundle: true, outfile: bundle, format: 'esm', platform: 'node', target: 'node22' });
  const child = spawnSync(process.execPath, [bundle], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 16 * 1024 * 1024 });
  if (child.status !== 0) throw new Error(`the bench stopped: ${child.signal ?? child.error?.message ?? `exit ${child.status}`}`);
  const json = JSON.parse(child.stdout.toString());
  writeFileSync(path.join(outDir, 'layered-results.json'), `${JSON.stringify(json, null, 1)}\n`);
  const table = layeredTableOf(json);
  writeFileSync(path.join(outDir, 'layered-table.md'), table);
  console.log(table);
  if (!json.controls.live) process.exitCode = 3;
} finally {
  rmSync(work, { recursive: true, force: true });
}
