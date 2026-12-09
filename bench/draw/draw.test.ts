/**
 * DRAW BENCH — THE PURE HELPERS' TESTS: the seeded data, the arithmetic and the
 * table. The browser half (`page-entry.tsx`, `runner.ts`) is slow and
 * machine-bound and runs only on purpose (`npm run bench:draw`); everything it
 * leans on that can be checked in milliseconds is checked here, including the
 * arms a happy run never reaches (a refusal, a crash, a timeout, a dead detector).
 */
import { describe, expect, it } from 'vitest';
import { equalWidthBins } from '../../src/data/bins.js';
import { binned, CATEGORIES, histogramData, lineData, mulberry32, rowId, scatterData, seriesData, seriesName } from './gen.js';
import { chartsOf, DEFAULT_CHARTS, DEFAULT_PLAN, longTasksOf, median, noteOf, planOf, skipReason, spreadOf, summarize } from './stats.js';
import { longTaskText, ms, outcomeText, spreadText, tableOf } from './table.js';
import type { Phase, PointSummary, Results, RunRecord } from './types.js';

describe('the seeded data', () => {
  it('is the same for the same seed and different for another', () => {
    expect(scatterData(50, 7)).toEqual(scatterData(50, 7));
    expect(scatterData(50, 7)).not.toEqual(scatterData(50, 8));
    expect(lineData(50, 7)).toEqual(lineData(50, 7));
    const a = mulberry32(1);
    const b = mulberry32(1);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('gives each scatter row its id, a category, a source row the selection reads and its own row id for hover', () => {
    const points = scatterData(200, 42);
    expect(points).toHaveLength(200);
    points.forEach((p, i) => {
      expect(p.id).toBe(rowId(i));
      expect(p.rowIds).toEqual([p.id]);
      expect(p.row).toEqual({ id: p.id, x: p.x, y: p.y, category: p.category });
      expect(CATEGORIES).toContain(p.category);
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    });
    expect(new Set(points.map((p) => p.category)).size).toBe(CATEGORIES.length);
  });

  it('puts every line row at its own x, in order, so the chart draws one vertex and one dot per row', () => {
    const line = lineData(100, 42);
    expect(line.map((p) => p.at)).toEqual(Array.from({ length: 100 }, (_, i) => i));
    expect(line.every((p, i) => p.rowIds.length === 1 && p.rowIds[0] === rowId(i) && Number.isFinite(p.value))).toBe(true);
  });

  it('deals the same count of points over many short series, a point each in turn', () => {
    const points = seriesData(10, 42, 4);
    expect(points).toEqual(seriesData(10, 42, 4));
    expect(points.map((p) => p.series)).toEqual(['s0', 's1', 's2', 's3', 's0', 's1', 's2', 's3', 's0', 's1']);
    expect(points.map((p) => p.at)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2]);
    expect(points.every((p, i) => p.rowIds.length === 1 && p.rowIds[0] === rowId(i) && Number.isFinite(p.value))).toBe(true);
    expect(seriesName(7)).toBe('s7');
    expect(() => seriesData(10, 1, 0)).toThrow(/series must be a whole number from 1 up, not 0/);
    expect(() => seriesData(10, 1, 1.5)).toThrow(/not 1.5/);
  });

  it('bins exactly as the library counts: the same edges and counts as equalWidthBins, every row listed once', () => {
    const n = 5_000;
    const ours = histogramData(n, 42, 40);
    const theirs = equalWidthBins(scatterData(n, 42).map((p) => p.x), { buckets: 40 }).bins;
    expect(ours.map(({ x0, x1, count }) => ({ x0, x1, count }))).toEqual(theirs);
    expect(ours.every((b) => b.rowIds.length === b.count)).toBe(true);
    expect(new Set(ours.flatMap((b) => b.rowIds)).size).toBe(n);
  });

  it('keeps the library\'s two edge cases: no rows is no bins, one value everywhere is one bin', () => {
    expect(histogramData(0, 42, 10)).toEqual([]);
    const same = scatterData(3, 1).map((p) => ({ ...p, x: 5 }));
    expect(binned(same, 10)).toEqual([{ x0: 5, x1: 5, count: 3, rowIds: ['r0', 'r1', 'r2'] }]);
    expect(equalWidthBins([5, 5, 5], { buckets: 10 }).bins).toEqual([{ x0: 5, x1: 5, count: 3 }]);
  });

  it('refuses a bucket count that is not a whole number from 1 up', () => {
    expect(() => histogramData(10, 1, 0)).toThrow(/whole number from 1 up, not 0/);
    expect(() => histogramData(10, 1, 2.5)).toThrow(/not 2.5/);
  });
});

describe('the plan and the arithmetic', () => {
  it('reads a plan in order, and refuses one it cannot read in words', () => {
    expect(planOf(DEFAULT_PLAN)).toEqual([{ rows: 10_000, runs: 5 }, { rows: 12_000, runs: 5 }, { rows: 100_000, runs: 5 }, { rows: 1_000_000, runs: 3 }]);
    expect(planOf(' 10:2 , 5:1 ,')).toEqual([{ rows: 10, runs: 2 }, { rows: 5, runs: 1 }]);
    expect(() => planOf('')).toThrow(/the plan is empty/);
    expect(() => planOf('10000')).toThrow(/"10000" is not rows:runs/);
    expect(() => planOf('10000:0')).toThrow(/"10000:0" is not rows:runs/);
    expect(() => planOf('0:3')).toThrow(/"0:3"/);
  });

  it('reads a chart list and refuses a name it does not draw', () => {
    expect(chartsOf('scatter, histogram')).toEqual(['scatter', 'histogram']);
    expect(chartsOf(DEFAULT_CHARTS)).toEqual(['scatter', 'line', 'line-series', 'histogram']);
    expect(() => chartsOf(' , ')).toThrow(/no chart named/);
    expect(() => chartsOf('scatter,pie')).toThrow(/"pie" is not a chart this bench draws/);
  });

  it('takes the median of odd and even counts, and has none for no readings', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(() => median([])).toThrow(/no readings/);
  });

  it('spreads readings as median and both ends, and answers null (never zero) for none', () => {
    expect(spreadOf([5, 1, 9, 3])).toEqual({ n: 4, median: 4, min: 1, max: 9 });
    expect(spreadOf([])).toBeNull();
  });
});

/** A phase that settled `frames` frames in: one frame is a chart that drew in one pass, more is one that drew in slices. */
const phase = (paintMs: number, longestTaskMs: number | null = null, frames = 1): Phase => ({ domMs: paintMs / 2, paintMs, settledMs: paintMs * frames, frames, longestTaskMs, longTasks: longestTaskMs === null ? 0 : 1, marks: 1 });
const drawn = (chart: RunRecord['chart'], rows: number, rep: number, paint: number, longest: number | null, heap: number | null = 10_485_760): RunRecord => ({
  chart, rows, rep, outcome: 'drawn', prepareMs: 1, firstDraw: phase(paint, longest, 2), hover: phase(paint / 4), hoverMove: phase(paint / 5), again: phase(paint / 10), selection: phase(paint / 3, longest === null ? null : longest * 2), domNodes: rows * 2, heapBytes: heap,
});

describe('a point\'s summary', () => {
  it('times only the runs that drew, counts every outcome, and keeps one note per distinct reason', () => {
    const runs: RunRecord[] = [
      drawn('scatter', 10, 0, 100, 60),
      drawn('scatter', 10, 1, 300, null, null),
      { chart: 'scatter', rows: 10, rep: 2, outcome: 'error', message: 'boom' },
      { chart: 'scatter', rows: 10, rep: 3, outcome: 'error', message: 'boom' },
      drawn('line', 10, 0, 999, 999),
    ];
    const p = summarize('scatter', 10, 4, runs);
    expect(p.outcomes).toEqual({ drawn: 2, error: 2 });
    expect(p.notes).toEqual(['page error: boom']);
    expect(p.firstDrawPaint).toEqual({ n: 2, median: 200, min: 100, max: 300 });
    expect(p.firstDrawDom).toEqual({ n: 2, median: 100, min: 50, max: 150 });
    // every mark painted: the last slice's frame, not the first
    expect(p.firstDrawSettled).toEqual({ n: 2, median: 400, min: 200, max: 600 });
    expect(p.longestTask).toEqual({ longest: { n: 1, median: 60, min: 60, max: 60 }, runs: 1 });
    expect(p.heapBytes).toEqual({ n: 1, median: 10_485_760, min: 10_485_760, max: 10_485_760 });
    expect(p.hoverPaint?.median).toBe(50);
    expect(p.hoverLongestTask).toEqual({ longest: null, runs: 0 });
    expect(p.hoverMovePaint?.median).toBe(40);
    // the same rows pushed again: until the update returned
    expect(p.againDom).toEqual({ n: 2, median: 10, min: 5, max: 15 });
    expect(p.selectionPaint?.n).toBe(2);
    expect(p.selectionLongestTask).toEqual({ longest: { n: 1, median: 120, min: 120, max: 120 }, runs: 1 });
    expect(p.domNodes?.median).toBe(20);
  });

  it('says every way a run can fail to draw in words', () => {
    const base = { chart: 'line' as const, rows: 1, rep: 0 };
    expect(noteOf(drawn('line', 1, 0, 1, null))).toBeNull();
    expect(noteOf({ ...base, outcome: 'refused', sentence: 'too small', prepareMs: 0, firstDraw: phase(1) })).toBe('refused: too small');
    expect(noteOf({ ...base, outcome: 'wrong', reason: '3 marks, not 4' })).toBe('wrong marks: 3 marks, not 4');
    expect(noteOf({ ...base, outcome: 'crashed', message: 'Target crashed' })).toBe('browser crashed: Target crashed');
    expect(noteOf({ ...base, outcome: 'timed-out', afterMs: 299_600 })).toBe('timed out: no answer within 300 s');
    expect(noteOf({ ...base, outcome: 'not-attempted', because: 'x' })).toBe('not attempted: x');
  });

  it('stops a chart after a timeout or a crash at its size or smaller, and only that chart', () => {
    const done: RunRecord[] = [
      drawn('line', 100, 0, 1, null),
      { chart: 'scatter', rows: 100, rep: 0, outcome: 'timed-out', afterMs: 1 },
      { chart: 'histogram', rows: 1_000, rep: 0, outcome: 'crashed', message: 'gone' },
    ];
    expect(skipReason('scatter', 100, done)).toBe('an earlier scatter run at 100 rows timed out');
    expect(skipReason('scatter', 1_000, done)).toBe('an earlier scatter run at 100 rows timed out');
    expect(skipReason('scatter', 10, done)).toBeNull();
    expect(skipReason('line', 1_000, done)).toBeNull();
    expect(skipReason('histogram', 1_000, done)).toBe('an earlier histogram run at 1,000 rows crashed the browser');
  });
});

describe('the table', () => {
  it('writes milliseconds with one decimal below 10 and whole, separated, above', () => {
    expect(ms(3.14159)).toBe('3.1');
    expect(ms(12_345.6)).toBe('12,346');
    expect(spreadText(null)).toBe('—');
    expect(spreadText({ n: 1, median: 42, min: 42, max: 42 })).toBe('42');
    expect(spreadText({ n: 3, median: 42, min: 5, max: 1_200 })).toBe('42 (5.0–1,200)');
    // readings that print alike are printed once, never as `16 (16–16)`
    expect(spreadText({ n: 3, median: 16.2, min: 16.1, max: 16.4 })).toBe('16');
  });

  const none = { longest: null, runs: 0 };
  const point = (over: Partial<PointSummary>): PointSummary => ({
    chart: 'scatter', rows: 10, planned: 3, outcomes: { drawn: 3 }, notes: [],
    firstDrawDom: null, firstDrawPaint: null, firstDrawSettled: null, longestTask: none,
    hoverPaint: null, hoverLongestTask: none, hoverMovePaint: null, againDom: null, selectionPaint: null, selectionLongestTask: none, heapBytes: null, domNodes: null, ...over,
  });

  it('says what the runs ended as', () => {
    expect(outcomeText(point({}))).toBe('3 of 3 drawn');
    expect(outcomeText(point({ outcomes: { 'timed-out': 1, 'not-attempted': 2 } }))).toBe('1 timed out, 2 not attempted');
    expect(outcomeText(point({ outcomes: { drawn: 1, refused: 1, wrong: 1, error: 1, crashed: 1 }, planned: 5 }))).toBe('1 drawn, 1 refused, 1 wrong marks, 1 page error, 1 crashed');
  });

  it('writes the long-task cell for no drawn run, no long task, some runs and every run', () => {
    expect(longTaskText(point({ outcomes: { crashed: 3 } }))).toBe('—');
    expect(longTaskText(point({}))).toBe('none ≥ 50');
    expect(longTaskText(point({ longestTask: { longest: { n: 1, median: 70, min: 70, max: 70 }, runs: 1 } }))).toBe('70 (1 of 3 runs)');
    expect(longTaskText(point({ longestTask: { longest: { n: 3, median: 70, min: 60, max: 90 }, runs: 3 } }))).toBe('70 (60–90)');
    // a hover's or a selection's own cell is asked by name; the first draw's is the default
    const hover = { longest: { n: 3, median: 55, min: 51, max: 58 }, runs: 3 };
    expect(longTaskText(point({ hoverLongestTask: hover }), hover)).toBe('55 (51–58)');
    expect(longTasksOf([phase(1, 80), phase(1), phase(1, 60)])).toEqual({ longest: { n: 2, median: 70, min: 60, max: 80 }, runs: 2 });
    expect(longTasksOf([])).toEqual(none);
  });

  const results = (live: boolean, runs: RunRecord[], points: PointSummary[]): Results => ({
    generatedAt: '2026-12-08T10:00:00.000Z',
    machine: { cpu: 'Test CPU', cores: 8, memoryBytes: 17_179_869_184, platform: 'darwin', release: '25.0.0', arch: 'arm64', node: 'v24.0.0', chromium: '149.0.0.0', playwrightCore: '1.61.1' },
    settings: { seed: 42, plan: [{ rows: 10, runs: 3 }], charts: ['scatter'], timeoutMs: 300_000, chart: { width: 800, height: 500 }, viewport: { width: 1200, height: 800, deviceScaleFactor: 1 }, buckets: 40, series: 2_000 },
    detectorControl: live ? { longTasks: 1, maxDurationMs: 81, live: true } : { longTasks: 0, maxDurationMs: 0, live: false },
    runs,
    points,
  });

  it('renders a live run: the machine, the control, a row per point, and says it is one machine\'s run', () => {
    const runs = [drawn('scatter', 10, 0, 100, 60), drawn('scatter', 10, 1, 120, 70), drawn('scatter', 10, 2, 140, 80)];
    const md = tableOf(results(true, runs, [summarize('scatter', 10, 3, runs)]));
    expect(md).toContain('# Draw bench — 2026-12-08');
    expect(md).toContain('One machine\'s run.');
    expect(md).toContain('Test CPU, 8 cores, 16,384 MiB memory, darwin 25.0.0 (arm64)');
    expect(md).toContain('headless Chromium 149.0.0.0 through playwright-core 1.61.1; Node v24.0.0');
    expect(md).toContain('10 rows × 3 runs');
    expect(md).toContain('timeout 300 s per run');
    expect(md).toContain('line-series 2,000 series');
    expect(md).toContain('each chart through its contract renderer');
    expect(md).toContain('The long-task column is readable.');
    expect(md).toContain('| chart | rows | runs | first draw: first frame | first draw: all marks | first draw: longest task | hover | hover: longest task | hover move | same rows again | selection | selection: longest task |');
    expect(md).toContain('| scatter | 10 | 3 of 3 drawn | 120 (100–140) | 240 (200–280) | 70 (60–80) | 30 (25–35) | none ≥ 50 | 24 (20–28) | 6.0 (5.0–7.0) | 40 (33–47) | 140 (120–160) | 10 | 20 |');
    expect(md).not.toContain('Runs that did not draw');
  });

  it('renders the void: a dead detector, and every run that did not draw listed in words', () => {
    const runs: RunRecord[] = [
      { chart: 'scatter', rows: 10, rep: 0, outcome: 'timed-out', afterMs: 300_000 },
      { chart: 'scatter', rows: 10, rep: 1, outcome: 'not-attempted', because: 'an earlier scatter run at 10 rows timed out' },
    ];
    const md = tableOf(results(false, runs, [summarize('scatter', 10, 3, runs)]));
    expect(md).toContain('Long-task detector control FAILED');
    expect(md).toContain('| scatter | 10 | 1 timed out, 1 not attempted | — | — | — | — | — | — | — | — | — | — | — |');
    expect(md).toContain('## Runs that did not draw');
    expect(md).toContain('- scatter at 10 rows — timed out: no answer within 300 s');
    expect(md).toContain('- scatter at 10 rows — not attempted: an earlier scatter run at 10 rows timed out');
  });
});
