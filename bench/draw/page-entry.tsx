/**
 * DRAW BENCH — THE PAGE. Bundled by `runner.ts` into one browser script (global
 * `DrawBench`) and run in headless Chromium, one fresh page per run.
 *
 * One run = one chart at one size:
 *   1. generate the seeded data (timed as `prepareMs`, outside every phase);
 *   2. FIRST DRAW — mount the chart with `flushSync`, so React's first render
 *      and commit finish inside the timed task (`domMs`); then wait for the
 *      next animation frame and the task after it, which is when style, layout
 *      and paint of that frame are done (`paintMs`); then go on frame by frame
 *      for as long as the chart says it is still drawing (`aria-busy` on its
 *      svg), so a chart that draws in slices is timed to its last one
 *      (`settledMs`; equal to `paintMs` for a chart that drew in one pass);
 *   3. HOVER — hand the chart the host's hover on one row (`hoverPort`), timed
 *      the same way;
 *   4. HOVER MOVE — move the hover to another row, timed the same way;
 *   5. SELECTION — hand the chart one selection clause (scatter: another view's
 *      interval on x, which dims; line and histogram: their own interval, which
 *      outlines), the hover still standing, timed the same way.
 * Each phase starts in its own `setTimeout` task, so the browser's long-task
 * detector sees it as a task; long tasks overlapping the phase's window (the
 * change until it settled) are kept. Every phase checks afterwards that the DOM
 * shows what it should: all marks drawn, the hover on exactly the mark of the
 * hovered row and no other, the expected number of selected or dimmed marks. A
 * chart that drew something else is a `wrong` run, never a number.
 *
 * The charts are imported from SOURCE (`ui/src`), the code the next build ships.
 */
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { useState, type JSX } from 'react';
import { VizScatter } from '../../ui/src/charts/VizScatter.js';
import { VizLine } from '../../ui/src/charts/VizLine.js';
import { VizHistogram } from '../../ui/src/charts/VizHistogram.js';
import { hoverPort, type HoverPort } from '../../ui/src/charts/hover/index.js';
import { selectionForView } from '../../ui/src/contract/selection.js';
import type { RenderSelection } from '../../ui/src/contract/types.js';
import { histogramData, lineData, rowId, scatterData } from './gen.js';
import type { ChartKind, DetectorControl, PageRun, Phase } from './types.js';

export interface RunConfig {
  readonly chart: ChartKind;
  readonly rows: number;
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly buckets: number;
}

/** What one chart needs: its element, the selection to hand it, and how to read its marks back. */
interface Plan {
  readonly draw: (hover: HoverPort | undefined, selection: RenderSelection | undefined) => JSX.Element;
  readonly selection: RenderSelection;
  /** Marks a full draw shows. */
  readonly marks: string;
  readonly expectedMarks: number;
  /** Marks wearing the selection's look, and how many should. */
  readonly selected: string;
  readonly expectedSelected: number;
  /** Marks (one per row, or bars) wearing the hover's look: a hover on one row lights exactly one. */
  readonly hovered: string;
  /** How the title of the mark of the row at `index` starts, or undefined where a mark stands for many rows. */
  readonly hoverTitle: (index: number) => string | undefined;
}

function planFor(c: RunConfig): Plan {
  const size = { width: c.width, height: c.height };
  if (c.chart === 'scatter') {
    const data = scatterData(c.rows, c.seed);
    // ANOTHER view's interval on x: this chart dims the rows outside it (the crossfilter look)
    const selection = selectionForView([{ viewId: 'other', field: 'x', kind: 'interval', value: [40, 60] }], 'scatter');
    const clause = [...selection.clauses.values()][0]!;
    return {
      draw: (hover, sel) => <VizScatter viewId="scatter" data={data} xField="x" yField="y" {...size} hover={hover} selection={sel} />,
      selection,
      marks: 'svg.vzf-scatter circle.vzf-dot',
      expectedMarks: c.rows,
      selected: 'svg.vzf-scatter circle.vzf-dot.vzf-dim',
      expectedSelected: data.filter((d) => !clause.predicate(d.row)).length,
      hovered: 'svg.vzf-scatter circle.vzf-dot.vzf-hovered[data-hovered="all"]',
      hoverTitle: (index) => `${rowId(index)} · `,
    };
  }
  if (c.chart === 'line') {
    const data = lineData(c.rows, c.seed);
    // its OWN interval on a run of numbers: the points inside it wear the outline
    const lo = Math.floor(c.rows / 4);
    const hi = Math.floor(c.rows / 2);
    const selection = selectionForView([{ viewId: 'line', field: 'at', kind: 'interval', value: [lo, hi] }], 'line');
    return {
      draw: (hover, sel) => <VizLine viewId="line" data={data} dateField="at" valueField="value" {...size} hover={hover} selection={sel} />,
      selection,
      marks: 'svg.vzf-line circle.vzf-line-dot',
      expectedMarks: c.rows,
      selected: 'svg.vzf-line circle.vzf-line-dot.vzf-selected',
      expectedSelected: hi - lo + 1,
      hovered: 'svg.vzf-line circle.vzf-line-dot.vzf-hovered[data-hovered="all"]',
      hoverTitle: (index) => `${String(index)} · `,
    };
  }
  const bins = histogramData(c.rows, c.seed, c.buckets);
  // its OWN interval over ten whole buckets: those ten bars wear the outline
  const first = Math.floor(bins.length / 4);
  const last = Math.min(bins.length - 1, first + 9);
  const selection = selectionForView([{ viewId: 'histogram', field: 'x', kind: 'interval', value: [bins[first]!.x0, bins[last]!.x1] }], 'histogram');
  return {
    draw: (hover, sel) => <VizHistogram viewId="histogram" data={bins} field="x" {...size} hover={hover} selection={sel} />,
    selection,
    marks: 'svg.vzf-histogram rect.vzf-histbar',
    expectedMarks: bins.length,
    selected: 'svg.vzf-histogram rect.vzf-histbar.vzf-selected',
    expectedSelected: last - first + 1,
    hovered: 'svg.vzf-histogram rect.vzf-histbar.vzf-hovered[data-hovered="some"]',
    hoverTitle: () => undefined,
  };
}

/** The setters the harness hands out, so a phase can change one prop from outside React. */
interface Controls {
  setHover?: (h: HoverPort | undefined) => void;
  setSelection?: (s: RenderSelection | undefined) => void;
}

function Harness({ plan, controls }: { readonly plan: Plan; readonly controls: Controls }): JSX.Element {
  const [hover, setHover] = useState<HoverPort | undefined>(undefined);
  const [selection, setSelection] = useState<RenderSelection | undefined>(undefined);
  // the setters are stable, so handing them out on every render hands out the same two functions
  controls.setHover = setHover;
  controls.setSelection = setSelection;
  return plan.draw(hover, selection);
}

const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const settle = async (): Promise<void> => {
  await nextFrame();
  await nextFrame();
  await new Promise((resolve) => setTimeout(resolve, 100));
};

/** Long tasks as the browser reports them, kept for the whole run. */
function longTaskLog(): { readonly within: (from: number, to: number) => number[]; readonly stop: () => void } {
  const seen: PerformanceEntry[] = [];
  const po = new PerformanceObserver((list) => { seen.push(...list.getEntries()); });
  po.observe({ type: 'longtask', buffered: false });
  return {
    within: (from, to) => {
      seen.push(...po.takeRecords());
      return seen.filter((e) => e.startTime < to && e.startTime + e.duration > from).map((e) => e.duration);
    },
    stop: () => po.disconnect(),
  };
}

/**
 * One timed phase, started in its own task: `act` changes state synchronously (`flushSync`), the clock
 * reads at the commit and again at the first task after each animation frame, until the chart no longer
 * says it is drawing (`busy`); `look` counts the marks afterwards, outside the clock.
 */
async function phase(act: () => void, look: () => number, tasks: ReturnType<typeof longTaskLog>, busy: () => boolean): Promise<Phase> {
  const timed = await new Promise<{ t0: number; tDom: number; tPaint: number; tSettled: number; frames: number }>((resolve, reject) => {
    setTimeout(() => {
      try {
        const t0 = performance.now();
        act();
        const tDom = performance.now();
        let frames = 0;
        let tPaint: number | undefined;
        const afterFrame = (): void => {
          requestAnimationFrame(() => setTimeout(() => {
            frames += 1;
            const now = performance.now();
            tPaint ??= now;
            if (busy()) afterFrame();
            else resolve({ t0, tDom, tPaint, tSettled: now, frames });
          }, 0));
        };
        afterFrame();
      } catch (error) {
        reject(error);
      }
    }, 0);
  });
  // long-task entries are delivered after the task ends: give them a moment to arrive
  await new Promise((resolve) => setTimeout(resolve, 50));
  const long = tasks.within(timed.t0, timed.tSettled);
  return {
    domMs: timed.tDom - timed.t0,
    paintMs: timed.tPaint - timed.t0,
    settledMs: timed.tSettled - timed.t0,
    frames: timed.frames,
    longestTaskMs: long.length === 0 ? null : Math.max(...long),
    longTasks: long.length,
    marks: look(),
  };
}

const heap = (): number | null => {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return memory === undefined ? null : memory.usedJSHeapSize;
};

export async function run(c: RunConfig): Promise<PageRun> {
  const pageErrors: string[] = [];
  const onError = (e: ErrorEvent): void => { pageErrors.push(e.message); };
  window.addEventListener('error', onError);
  let root: Root | undefined;
  const tasks = longTaskLog();
  try {
    const p0 = performance.now();
    const plan = planFor(c);
    const prepareMs = performance.now() - p0;
    const host = document.querySelector('main')!;
    const count = (selector: string): number => host.querySelectorAll(selector).length;
    const controls: Controls = {};
    // a chart that draws in slices says so on its svg until its last mark is in (`aria-busy`)
    const busy = (): boolean => host.querySelector('svg.vzf-chart[aria-busy="true"]') !== null;
    /** Why the hover is not on exactly the mark of the row at `index`, or null when it is. */
    const hoverFault = (index: number): string | null => {
      const lit = [...host.querySelectorAll(plan.hovered)];
      if (lit.length !== 1) return `a hover on one row lights ${String(lit.length)} marks (${plan.hovered}), not 1`;
      const starts = plan.hoverTitle(index);
      const title = lit[0]!.querySelector('title')?.textContent ?? '';
      return starts === undefined || title.startsWith(starts) ? null : `the hovered mark is "${title}", not the one of row ${rowId(index)}`;
    };
    await settle();

    const firstDraw = await phase(() => {
      root = createRoot(host);
      flushSync(() => root!.render(<Harness plan={plan} controls={controls} />));
    }, () => count(plan.marks), tasks, busy);
    const refusal = host.querySelector('.vzf-chart-refusal');
    if (refusal !== null) return { outcome: 'refused', sentence: refusal.textContent ?? '', prepareMs, firstDraw };
    if (firstDraw.marks !== plan.expectedMarks) return { outcome: 'wrong', reason: `the first draw shows ${String(firstDraw.marks)} marks, not ${String(plan.expectedMarks)}` };
    const domNodes = document.getElementsByTagName('*').length;
    const heapBytes = heap();
    await settle();

    const first = Math.floor(c.rows / 2);
    const second = Math.floor(c.rows / 3);
    const hover = await phase(() => flushSync(() => controls.setHover!(hoverPort([rowId(first)]))), () => count(plan.hovered), tasks, busy);
    const hoverWrong = hoverFault(first);
    if (hoverWrong !== null) return { outcome: 'wrong', reason: hoverWrong };
    await settle();

    const hoverMove = await phase(() => flushSync(() => controls.setHover!(hoverPort([rowId(second)]))), () => count(plan.hovered), tasks, busy);
    const moveWrong = hoverFault(second);
    if (moveWrong !== null) return { outcome: 'wrong', reason: `after the hover moved, ${moveWrong}` };
    await settle();

    const selection = await phase(() => flushSync(() => controls.setSelection!(plan.selection)), () => count(plan.selected), tasks, busy);
    if (selection.marks !== plan.expectedSelected) return { outcome: 'wrong', reason: `the selection marks ${String(selection.marks)} marks, not ${String(plan.expectedSelected)}` };
    // the hover stood through the selection change: it is still on its one mark
    const keptWrong = hoverFault(second);
    if (keptWrong !== null) return { outcome: 'wrong', reason: `after the selection, ${keptWrong}` };
    if (pageErrors.length > 0) return { outcome: 'error', message: pageErrors.join(' | ') };
    return { outcome: 'drawn', prepareMs, firstDraw, hover, hoverMove, selection, domNodes, heapBytes };
  } catch (error) {
    return { outcome: 'error', message: error instanceof Error ? error.message : String(error) };
  } finally {
    tasks.stop();
    window.removeEventListener('error', onError);
  }
}

/**
 * The positive control: a deliberate 80 ms block in its own task must come back as a long task.
 * If it does not, the long-task column is void (a dead detector reads "no long task" in the same
 * voice as a fast chart).
 */
export async function detectorControl(): Promise<DetectorControl> {
  const durations: number[] = [];
  const po = new PerformanceObserver((list) => { for (const e of list.getEntries()) durations.push(e.duration); });
  po.observe({ type: 'longtask', buffered: false });
  await new Promise<void>((resolve) => {
    setTimeout(() => {
      const until = performance.now() + 80;
      while (performance.now() < until) { /* the deliberate block */ }
      resolve();
    }, 0);
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  for (const e of po.takeRecords()) durations.push(e.duration);
  po.disconnect();
  await nextTask();
  const maxDurationMs = durations.length === 0 ? 0 : Math.max(...durations);
  return { longTasks: durations.length, maxDurationMs, live: durations.length >= 1 && maxDurationMs >= 80 };
}
