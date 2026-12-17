import type { DenseMark, DenseSampling } from './plot.js';

type Run = readonly DenseMark[];
type Retain = (index: number, start: number, end: number) => void;
type Measure = (mark: DenseMark) => number;

// Use projected values. This keeps triangle areas bounded even for very large
// measured values. Every returned index refers to an actual source observation.
function triangle(p: Run, last: number, start: number, end: number, next: number) {
  let x = 0, y = 0;
  for (let i = end; i < next; i++) {
    x += p[i]!.x;
    y += p[i]!.y;
  }
  const a = p[last]!;
  const dx = x / (next - end) - a.x;
  const dy = y / (next - end) - a.y;
  let winner = start, best = -1;
  for (let i = start; i < end; i++) {
    const b = p[i]!;
    const area = Math.abs(dx * (b.y - a.y) - dy * (b.x - a.x));
    if (area > best) {
      best = area;
      winner = i;
    }
  }
  return winner;
}

// Opposite extremes elsewhere on the line can round every projected y here
// to exactly the same pixel. Choose extrema before that loss of precision.
function envelope(p: Run, start: number, end: number, measure: Measure, keep: Retain) {
  let lo = start, hi = start;
  let min = measure(p[start]!), max = min;
  for (let i = start + 1; i < end; i++) {
    const value = measure(p[i]!);
    if (value < min) { lo = i; min = value; }
    if (value > max) { hi = i; max = value; }
  }
  keep(Math.min(lo, hi), start, end);
  if (lo !== hi) keep(Math.max(lo, hi), start, end);
}

/** Partition each run independently. Endpoints and very short runs are exact.
 * minmax needs two slots per interior bucket, LTTB needs one. Never trade a gap
 * or a singleton for a tighter budget. The caller reports the actual mark count. */
export function sample(runs: readonly Run[], sampling: DenseSampling, budget: number, measure: Measure, visit: (run: Run) => Retain) {
  const slots = sampling === 'minmax' ? 2 : 1;
  const minimum = (run: Run) => Math.min(2 + slots, run.length);
  const floor = runs.reduce((sum, run) => sum + minimum(run), 0);
  const room = runs.reduce((sum, run) => sum + run.length, 0) - floor;
  const extra = Math.min(room, Math.max(0, budget - floor));
  let used = 0, assigned = 0;
  for (const run of runs) {
    const keep = visit(run);
    const n = run.length;
    const base = minimum(run);
    used += n - base;
    const through = room ? Math.floor(used * extra / room) : 0;
    const target = base + through - assigned;
    assigned = through;
    if (sampling === 'none' || n <= target) {
      for (let i = 0; i < n; i++) keep(i, i, i + 1);
      continue;
    }
    const buckets = Math.floor((target - 2) / slots);
    const edge = (i: number) => 1 + Math.floor(i * (n - 2) / buckets);
    keep(0, 0, 1);
    let last = 0;
    for (let b = 0; b < buckets; b++) {
      const start = edge(b), end = edge(b + 1);
      if (sampling === 'minmax') envelope(run, start, end, measure, keep);
      else {
        last = triangle(run, last, start, end, Math.min(n, edge(b + 2)));
        keep(last, start, end);
      }
    }
    keep(n - 1, n - 1, n);
  }
}
