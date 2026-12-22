/**
 * `npm run bench:inside`: bundle `page-entry.ts`, run it in a headless browser, write
 * `results.json` and `table.md` beside this file (or into the folder named as
 * the first argument). Dead controls exit 3.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { chromium } from 'playwright-core';
import { tableOf } from './table.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] ?? here;
const SIZES = [{ nodes: 5_000, boxes: 400, edges: 10_000 }, { nodes: 10_000, boxes: 800, edges: 20_000 }];
const REPS = 9;
const round = (ms) => Math.round(ms * 10) / 10;
const at = (sorted, share) => sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)];

const { outputFiles } = await esbuild.build({
  entryPoints: [path.join(here, 'page-entry.ts')], bundle: true, write: false, format: 'iife', globalName: 'bench', platform: 'browser', target: 'es2022', jsx: 'automatic', logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"' },
  // the fixture of the shop waits with vitest in a test, and never here
  alias: { vitest: path.join(here, 'no-vitest.mjs') },
});
const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
try {
  const page = await browser.newPage({ viewport: { width: 940, height: 700 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.setContent(`<!doctype html><style>${readFileSync(path.join(here, '../../ui/src/styles.css'), 'utf8')}</style><main></main>`);
  await page.addScriptTag({ content: outputFiles[0].text });
  const clockReadMs = round(await page.evaluate(() => window.bench.clock(40)));
  const sizes = [];
  for (const size of SIZES) {
    const { times, acts, ...measured } = await page.evaluate(([s, reps]) => window.bench.measure(s, reps), [size, REPS]);
    if (errors.length) throw errors[0];
    if (acts !== 2 * (REPS + 1)) throw new Error(`each press must be one act of the record: ${acts}`);
    sizes.push({ ...measured, steps: Object.entries(times).map(([step, all]) => {
      const sorted = [...all].sort((a, b) => a - b);
      return { step, ms: round(at(sorted, 0.5)), p95Ms: round(at(sorted, 0.95)) };
    }) });
  }
  const clock = Math.abs(clockReadMs - 40) < 8;
  const grows = sizes[1].steps[1].ms > sizes[0].steps[1].ms; // opening the chart reads every row
  const json = {
    node: process.version, chromium: browser.version(), platform: `${process.platform} ${process.arch}`, cpu: cpus()[0]?.model ?? 'unknown', generatedAt: new Date().toISOString(),
    reps: REPS, controls: { clockAskedMs: 40, clockReadMs, clock, grows, live: clock && grows }, sizes,
  };
  writeFileSync(path.join(outDir, 'results.json'), `${JSON.stringify(json, null, 1)}\n`);
  const table = tableOf(json);
  writeFileSync(path.join(outDir, 'table.md'), table);
  console.log(table);
  if (!json.controls.live) process.exitCode = 3;
} finally {
  await browser.close();
}
