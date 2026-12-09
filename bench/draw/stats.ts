/**
 * DRAW BENCH — THE ARITHMETIC: the plan a run follows, the spread of a set of
 * readings, and the summary of one chart at one size. Pure, so `draw.test.ts`
 * checks every arm in milliseconds; the runner and the table only call it.
 */
import { CHART_KINDS, type ChartKind, type LongTasks, type Phase, type PlanStep, type PointSummary, type RunOutcome, type RunRecord, type Spread } from './types.js';

/**
 * The default plan: fewer runs at a million rows, where one run can take minutes. 12,000 rows is
 * the first size past the 10,000 marks a chart draws in one pass, where a draw in slices costs the
 * most against the pass it replaced.
 */
export const DEFAULT_PLAN = '10000:5,12000:5,100000:5,1000000:3';

/** The charts a run draws when none are named: all of them. */
export const DEFAULT_CHARTS = CHART_KINDS.join(',');

/**
 * Read a plan, `rows:runs,rows:runs,…` (for example `10000:5,100000:3`). Sizes run
 * in the order given; a size or a run count that is not a whole number from 1 up is
 * refused in words, never guessed.
 */
export function planOf(spec: string): PlanStep[] {
  const steps = spec.split(',').map((part) => part.trim()).filter((part) => part.length > 0);
  if (steps.length === 0) throw new Error('the plan is empty: give it as rows:runs, for example 10000:5');
  return steps.map((part) => {
    const m = /^(\d+):(\d+)$/.exec(part);
    const rows = m ? Number(m[1]) : NaN;
    const runs = m ? Number(m[2]) : NaN;
    if (!(rows >= 1 && runs >= 1)) throw new Error(`"${part}" is not rows:runs with both whole numbers from 1 up`);
    return { rows, runs };
  });
}

/** Read a chart list, `scatter,line,histogram`; an unknown name is refused in words. */
export function chartsOf(spec: string): ChartKind[] {
  const names = spec.split(',').map((part) => part.trim()).filter((part) => part.length > 0);
  if (names.length === 0) throw new Error(`no chart named: give one or more of ${CHART_KINDS.join(', ')}`);
  return names.map((name) => {
    const kind = CHART_KINDS.find((k) => k === name);
    if (kind === undefined) throw new Error(`"${name}" is not a chart this bench draws (${CHART_KINDS.join(', ')})`);
    return kind;
  });
}

/** The median: the middle reading, or the mean of the two middle ones. */
export function median(xs: readonly number[]): number {
  if (xs.length === 0) throw new RangeError('no readings have no median');
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** The median and both ends, or null for no readings — never a zero standing in for "not measured". */
export function spreadOf(xs: readonly number[]): Spread | null {
  if (xs.length === 0) return null;
  return { n: xs.length, median: median(xs), min: Math.min(...xs), max: Math.max(...xs) };
}

/** The words for a run that did not draw. */
export function noteOf(run: RunRecord): string | null {
  switch (run.outcome) {
    case 'drawn': return null;
    case 'refused': return `refused: ${run.sentence}`;
    case 'wrong': return `wrong marks: ${run.reason}`;
    case 'error': return `page error: ${run.message}`;
    case 'crashed': return `browser crashed: ${run.message}`;
    case 'timed-out': return `timed out: no answer within ${String(Math.round(run.afterMs / 1000))} s`;
    case 'not-attempted': return `not attempted: ${run.because}`;
  }
}

/** The longest long task of one phase over the runs that saw one, and how many did. */
export function longTasksOf(phases: readonly Phase[]): LongTasks {
  const longest = phases.flatMap((p) => (p.longestTaskMs === null ? [] : [p.longestTaskMs]));
  return { longest: spreadOf(longest), runs: longest.length };
}

/** One chart at one size: what every run ended as, and the spreads of the runs that drew. */
export function summarize(chart: ChartKind, rows: number, planned: number, all: readonly RunRecord[]): PointSummary {
  const runs = all.filter((r) => r.chart === chart && r.rows === rows);
  const outcomes: Partial<Record<RunOutcome, number>> = {};
  for (const r of runs) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
  const notes = [...new Set(runs.map(noteOf).filter((n): n is string => n !== null))];
  const drawn = runs.flatMap((r) => (r.outcome === 'drawn' ? [r] : []));
  const heaps = drawn.flatMap((r) => (r.heapBytes === null ? [] : [r.heapBytes]));
  return {
    chart,
    rows,
    planned,
    outcomes,
    notes,
    firstDrawDom: spreadOf(drawn.map((r) => r.firstDraw.domMs)),
    firstDrawPaint: spreadOf(drawn.map((r) => r.firstDraw.paintMs)),
    firstDrawSettled: spreadOf(drawn.map((r) => r.firstDraw.settledMs)),
    longestTask: longTasksOf(drawn.map((r) => r.firstDraw)),
    hoverPaint: spreadOf(drawn.map((r) => r.hover.settledMs)),
    hoverLongestTask: longTasksOf(drawn.map((r) => r.hover)),
    hoverMovePaint: spreadOf(drawn.map((r) => r.hoverMove.settledMs)),
    againDom: spreadOf(drawn.map((r) => r.again.domMs)),
    selectionPaint: spreadOf(drawn.map((r) => r.selection.settledMs)),
    selectionLongestTask: longTasksOf(drawn.map((r) => r.selection)),
    heapBytes: spreadOf(heaps),
    domNodes: spreadOf(drawn.map((r) => r.domNodes)),
  };
}

/**
 * Whether a run at this chart and size should still be attempted: not once an
 * earlier run of the same chart at the same size or smaller timed out or crashed
 * (a bigger draw of the same chart will not do better, and each costs a full
 * timeout). Answers the reason, or null to go ahead.
 */
export function skipReason(chart: ChartKind, rows: number, done: readonly RunRecord[]): string | null {
  const stop = done.find((r) => r.chart === chart && r.rows <= rows && (r.outcome === 'timed-out' || r.outcome === 'crashed'));
  if (stop === undefined) return null;
  const what = stop.outcome === 'timed-out' ? 'timed out' : 'crashed the browser';
  return `an earlier ${chart} run at ${stop.rows.toLocaleString('en-US')} rows ${what}`;
}
