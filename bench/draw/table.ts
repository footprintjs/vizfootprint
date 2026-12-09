/**
 * DRAW BENCH — THE TABLE. A results object in, one markdown report out.
 *
 * Its own module so the arms a happy run never reaches (a refusal, a crash, a
 * timeout, a dead long-task detector, a run that never saw a long task) are
 * rendered by `draw.test.ts` from hand-written fixtures, not first met in a
 * checked-in report.
 *
 * The order is the order a reader needs: the machine, the control (a dead
 * detector makes the long-task column void), the numbers, then every run that
 * did not draw, in words.
 */
import type { LongTasks, PointSummary, Results, Spread } from './types.js';

/** A millisecond reading: one decimal below 10, whole above, thousands separated. */
export function ms(x: number): string {
  return x < 10 ? x.toFixed(1) : Math.round(x).toLocaleString('en-US');
}

/** `median (min–max)`, or `—` where nothing was measured; a single reading, or readings that print alike, is just itself. */
export function spreadText(s: Spread | null, unit: (x: number) => string = ms): string {
  if (s === null) return '—';
  if (s.n === 1 || unit(s.min) === unit(s.max)) return unit(s.median);
  return `${unit(s.median)} (${unit(s.min)}–${unit(s.max)})`;
}

const mib = (bytes: number): string => `${Math.round(bytes / 1_048_576).toLocaleString('en-US')}`;
const count = (x: number): string => Math.round(x).toLocaleString('en-US');

/** What every run of a point ended as, in a few words: `5 of 5 drawn`, `1 timed out, 2 not attempted`. */
export function outcomeText(p: PointSummary): string {
  const order = ['drawn', 'refused', 'wrong', 'error', 'crashed', 'timed-out', 'not-attempted'] as const;
  const words: Record<(typeof order)[number], string> = {
    drawn: 'drawn', refused: 'refused', wrong: 'wrong marks', error: 'page error',
    crashed: 'crashed', 'timed-out': 'timed out', 'not-attempted': 'not attempted',
  };
  const drawn = p.outcomes.drawn ?? 0;
  if (drawn === p.planned) return `${String(drawn)} of ${String(p.planned)} drawn`;
  return order.flatMap((o) => (p.outcomes[o] === undefined ? [] : [`${String(p.outcomes[o])} ${words[o]}`])).join(', ');
}

/** A long-task cell of one phase: the spread over the runs that saw one, how many did, or that none did. */
export function longTaskText(p: PointSummary, tasks: LongTasks = p.longestTask): string {
  const drawn = p.outcomes.drawn ?? 0;
  if (drawn === 0) return '—';
  if (tasks.longest === null) return 'none ≥ 50';
  const some = tasks.runs === drawn ? '' : ` (${String(tasks.runs)} of ${String(drawn)} runs)`;
  return spreadText(tasks.longest) + some;
}

export function tableOf(r: Results): string {
  const m = r.machine;
  const s = r.settings;
  const out: string[] = [];
  out.push(`# Draw bench — ${r.generatedAt.slice(0, 10)}`);
  out.push('');
  out.push('**One machine\'s run.** These numbers say how today\'s charts behaved on the machine below, on this date, under this bench. They are not a promise for any other machine, browser or page. See `README.md` beside this file for what each number does and does not mean.');
  out.push('');
  out.push(`- machine: ${m.cpu}, ${String(m.cores)} cores, ${mib(m.memoryBytes)} MiB memory, ${m.platform} ${m.release} (${m.arch})`);
  out.push(`- browser: headless Chromium ${m.chromium} through playwright-core ${m.playwrightCore}; Node ${m.node}`);
  out.push(`- mount: each chart through its contract renderer (\`mount\`, then \`update\` for every change), with a host's voice on the \`hover\` verb
- page: ${String(s.viewport.width)} × ${String(s.viewport.height)} viewport at device scale ${String(s.viewport.deviceScaleFactor)}; each chart ${String(s.chart.width)} × ${String(s.chart.height)} px; React production build`);
  out.push(`- data: seed ${String(s.seed)}; histogram ${String(s.buckets)} buckets; line-series ${s.series.toLocaleString('en-US')} series; plan ${s.plan.map((p) => `${p.rows.toLocaleString('en-US')} rows × ${String(p.runs)} runs`).join(', ')}; each run a fresh page; timeout ${String(Math.round(s.timeoutMs / 1000))} s per run`);
  out.push(`- generated ${r.generatedAt}`);
  out.push('');
  const c = r.detectorControl;
  out.push(c.live
    ? `Long-task detector control: a deliberate 80 ms block was reported (${String(c.longTasks)} long task, ${ms(c.maxDurationMs)} ms). The long-task column is readable.`
    : `**Long-task detector control FAILED: a deliberate 80 ms block was not reported. The long-task column below is void.**`);
  out.push('');
  out.push('Times in ms, as median (min–max) over the runs that drew. "First frame" = to the first task after the next animation frame. "All marks", and every hover and selection time = to the first task after the frame in which the chart no longer says it is drawing, so a chart that draws in slices is timed to its last one. A hover, a hover move and a selection are one change each on a settled chart. "Same rows again" = the host pushes the same rows and the same everything once more, timed until the update returns: what a push that changes nothing costs. A longest task is the longest one from the change until it settled.');
  out.push('');
  out.push('| chart | rows | runs | first draw: first frame | first draw: all marks | first draw: longest task | hover | hover: longest task | hover move | same rows again | selection | selection: longest task | JS heap after draw (MiB) | elements |');
  out.push('|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const p of r.points) {
    out.push(`| ${p.chart} | ${p.rows.toLocaleString('en-US')} | ${outcomeText(p)} | ${spreadText(p.firstDrawPaint)} | ${spreadText(p.firstDrawSettled)} | ${longTaskText(p)} | ${spreadText(p.hoverPaint)} | ${longTaskText(p, p.hoverLongestTask)} | ${spreadText(p.hoverMovePaint)} | ${spreadText(p.againDom)} | ${spreadText(p.selectionPaint)} | ${longTaskText(p, p.selectionLongestTask)} | ${spreadText(p.heapBytes, mib)} | ${spreadText(p.domNodes, count)} |`);
  }
  const noted = r.points.filter((p) => p.notes.length > 0);
  if (noted.length > 0) {
    out.push('');
    out.push('## Runs that did not draw');
    out.push('');
    for (const p of noted) for (const n of p.notes) out.push(`- ${p.chart} at ${p.rows.toLocaleString('en-US')} rows — ${n}`);
  }
  out.push('');
  return out.join('\n');
}
