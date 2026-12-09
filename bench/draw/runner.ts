/**
 * DRAW BENCH — THE RUNNER. Bundles `page-entry.tsx`, drives headless Chromium
 * through playwright-core, runs the plan, and writes the dated results.
 *
 * `run.mjs` bundles this file for Node and calls `main()`. Knobs (environment):
 *   DRAW_BENCH_PLAN        `rows:runs,…`            default `10000:5,12000:5,100000:5,1000000:3`
 *   DRAW_BENCH_CHARTS      `scatter,line,line-series,histogram` default all four
 *   DRAW_BENCH_TIMEOUT_MS  one run's whole budget   default 300000 (five minutes)
 *   DRAW_BENCH_SEED        the data seed            default 42
 *   DRAW_BENCH_OUT         where the results go     default bench/draw/results
 *   VZF_CHROME             a Chromium to launch instead of playwright-core's own
 *
 * The browser is a disposable loopback server this runner owns: a run that does
 * not answer within the timeout is ended by killing it (a page stuck in one
 * synchronous render cannot be asked to stop), and the next run gets a new one.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { chromium, type Browser, type BrowserServer, type Page } from 'playwright-core';
import type * as PageEntry from './page-entry.js';
import { chartsOf, DEFAULT_CHARTS, DEFAULT_PLAN, planOf, skipReason, summarize } from './stats.js';
import { tableOf } from './table.js';
import type { DetectorControl, HostRun, Machine, PageRun, Results, RunRecord, Settings } from './types.js';

declare const DrawBench: typeof PageEntry;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HERE = path.join(ROOT, 'bench', 'draw');

async function pageScript(): Promise<string> {
  const built = await esbuild.build({
    entryPoints: [path.join(HERE, 'page-entry.tsx')],
    bundle: true, write: false, format: 'iife', globalName: 'DrawBench', platform: 'browser', target: 'es2022',
    jsx: 'automatic',
    // React's production build: a bench of the development build measures React's checks, not the chart
    define: { 'process.env.NODE_ENV': '"production"' },
    // the library's DuckDB connector (reached through a barrel, never called by the charts) reads
    // `import.meta`, which an IIFE leaves empty; the warning is about code this page never runs
    logOverride: { 'empty-import-meta': 'silent' },
  });
  return built.outputFiles[0]!.text;
}

interface Owned {
  readonly browser: Browser;
  readonly server: BrowserServer;
}

async function launch(): Promise<Owned> {
  const server = await chromium.launchServer({
    headless: true, host: '127.0.0.1', executablePath: process.env['VZF_CHROME'],
    // a heap reading to the byte rather than Chromium's rounded buckets
    args: ['--enable-precise-memory-info'],
  });
  const browser = await chromium.connect(server.wsEndpoint());
  return { browser, server };
}

const VIEWPORT = { width: 1200, height: 800, deviceScaleFactor: 1 };
const CHART = { width: 800, height: 500 };
/** The series `line-series` deals its points over: enough that a chart drawing a series a frame would take that many frames. */
const SERIES = 2_000;

/** One fresh page with the stylesheet and the bench script loaded. */
async function openPage(owned: Owned, script: string, css: string): Promise<Page> {
  const context = await owned.browser.newContext({ viewport: { width: VIEWPORT.width, height: VIEWPORT.height }, deviceScaleFactor: VIEWPORT.deviceScaleFactor });
  const page = await context.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0"><main style="width:${String(CHART.width)}px;height:${String(CHART.height)}px"></main></body></html>`);
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: script });
  return page;
}

type Answer<T> = { readonly kind: 'value'; readonly value: T } | { readonly kind: 'crashed'; readonly message: string } | { readonly kind: 'timed-out' };

/** Ask the page, with the run's deadline and the page's crash raced against the answer. */
async function ask<T>(page: Page, timeoutMs: number, question: () => Promise<T>): Promise<Answer<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Answer<T>>((resolve) => { timer = setTimeout(() => resolve({ kind: 'timed-out' }), timeoutMs); });
  const crash = new Promise<Answer<T>>((resolve) => { page.once('crash', () => resolve({ kind: 'crashed', message: 'the page crashed (renderer process gone)' })); });
  const answer = question().then(
    (value): Answer<T> => ({ kind: 'value', value }),
    (error: unknown): Answer<T> => ({ kind: 'crashed', message: error instanceof Error ? error.message.split('\n')[0]! : String(error) }),
  );
  try {
    return await Promise.race([answer, timeout, crash]);
  } finally {
    clearTimeout(timer);
  }
}

function machineOf(chromiumVersion: string): Machine {
  const require = createRequire(import.meta.url);
  const pw = require('playwright-core/package.json') as { version: string };
  const cpus = os.cpus();
  return {
    cpu: cpus[0]?.model ?? 'unknown',
    cores: cpus.length,
    memoryBytes: os.totalmem(),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    node: process.version,
    chromium: chromiumVersion,
    playwrightCore: pw.version,
  };
}

const say = (line: string): void => { process.stdout.write(line + '\n'); };

export async function main(): Promise<void> {
  const env = process.env;
  const plan = planOf(env['DRAW_BENCH_PLAN'] ?? DEFAULT_PLAN);
  const charts = chartsOf(env['DRAW_BENCH_CHARTS'] ?? DEFAULT_CHARTS);
  const timeoutMs = Number(env['DRAW_BENCH_TIMEOUT_MS'] ?? 300_000);
  const seed = Number(env['DRAW_BENCH_SEED'] ?? 42);
  const outDir = env['DRAW_BENCH_OUT'] ?? path.join(HERE, 'results');
  if (!(timeoutMs > 0) || !Number.isInteger(seed)) throw new Error('DRAW_BENCH_TIMEOUT_MS must be a number above 0 and DRAW_BENCH_SEED a whole number');
  const settings: Settings = { seed, plan, charts, timeoutMs, chart: CHART, viewport: VIEWPORT, buckets: 40, series: SERIES };

  const script = await pageScript();
  const css = readFileSync(path.join(ROOT, 'ui', 'src', 'styles.css'), 'utf8');
  let owned = await launch();
  const machine = machineOf(owned.browser.version());
  say(`draw bench: ${machine.cpu} · Chromium ${machine.chromium} · Node ${machine.node}`);

  const runs: RunRecord[] = [];
  let control: DetectorControl;
  try {
    const page = await openPage(owned, script, css);
    control = await page.evaluate(() => DrawBench.detectorControl());
    await page.context().close();
    say(`long-task detector control: ${control.live ? 'live' : 'DEAD — the long-task column will be void'} (${String(control.longTasks)} task, ${control.maxDurationMs.toFixed(0)} ms)`);

    for (const step of plan) {
      for (let rep = 0; rep < step.runs; rep++) {
        // rotate the chart order each rep, so no chart always runs first on a cold machine
        const order = charts.map((_, i) => charts[(i + rep) % charts.length]!);
        for (const chart of order) {
          const skip = skipReason(chart, step.rows, runs);
          if (skip !== null) {
            runs.push({ chart, rows: step.rows, rep, outcome: 'not-attempted', because: skip });
            say(`${chart} ${String(step.rows)} rep ${String(rep)}: not attempted — ${skip}`);
            continue;
          }
          const result = await oneRun(owned, script, css, { chart, rows: step.rows, seed, ...CHART, buckets: settings.buckets, series: settings.series }, timeoutMs);
          runs.push({ chart, rows: step.rows, rep, ...result });
          say(`${chart} ${String(step.rows)} rep ${String(rep)}: ${result.outcome}${result.outcome === 'drawn' ? ` — first draw ${result.firstDraw.paintMs.toFixed(0)} ms to its first frame, ${result.firstDraw.settledMs.toFixed(0)} ms to all marks (${String(result.firstDraw.frames)} frames); hover ${result.hover.settledMs.toFixed(0)} ms; hover move ${result.hoverMove.settledMs.toFixed(0)} ms; same rows again ${result.again.domMs.toFixed(1)} ms; selection ${result.selection.settledMs.toFixed(0)} ms` : ''}`);
          if (result.outcome === 'timed-out' || result.outcome === 'crashed') {
            // the browser may be wedged: end it and start a clean one for the next run
            await owned.server.kill();
            owned = await launch();
          }
        }
      }
    }
  } finally {
    await owned.server.kill();
  }

  const points = plan.flatMap((step) => charts.map((chart) => summarize(chart, step.rows, step.runs, runs)));
  const generatedAt = new Date().toISOString();
  const results: Results = { generatedAt, machine, settings, detectorControl: control, runs, points };
  mkdirSync(outDir, { recursive: true });
  const day = generatedAt.slice(0, 10);
  writeFileSync(path.join(outDir, `${day}.json`), JSON.stringify(results, null, 2) + '\n');
  writeFileSync(path.join(outDir, `${day}.md`), tableOf(results));
  say(`wrote ${path.join(outDir, `${day}.json`)} and ${day}.md`);
}

async function oneRun(owned: Owned, script: string, css: string, config: PageEntry.RunConfig, timeoutMs: number): Promise<PageRun | HostRun> {
  const started = Date.now();
  let page: Page | undefined;
  try {
    page = await openPage(owned, script, css);
    const open = page;
    const answer = await ask(open, timeoutMs, () => open.evaluate((c) => DrawBench.run(c), config));
    if (answer.kind === 'timed-out') return { outcome: 'timed-out', afterMs: Date.now() - started };
    if (answer.kind === 'crashed') return { outcome: 'crashed', message: answer.message };
    return answer.value;
  } finally {
    // a wedged page cannot be closed politely; the caller kills the browser instead
    if (page !== undefined && Date.now() - started < timeoutMs) {
      const closing = page.context().close().catch(() => undefined);
      await Promise.race([closing, new Promise((resolve) => setTimeout(resolve, 10_000))]);
    }
  }
}

