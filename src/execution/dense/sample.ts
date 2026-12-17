import type { DenseReading as Reading, DenseGeometry } from './geometry.js';

type Run = readonly Reading[];
type Retain = (index: number, start: number, end: number) => void;
export interface Projection {
  x(value: number): number;
  y(value: number): number;
  column(value: number): number;
}

export function unit(value: number, lo: number, hi: number) {
  if (lo === hi) return 0.5;
  if (!Number.isFinite(hi - lo)) return (value / 2 - lo / 2) / (hi / 2 - lo / 2);
  return (value - lo) / (hi - lo);
}

// Use projected values for bounded triangle areas, even for opposite enormous
// values. Compute coordinates directly without allocating a mark per input.
function triangle(p: Run, last: number, start: number, end: number, next: number, scale: Projection) {
  let x = 0, y = 0;
  for (let i = end; i < next; i++) {
    x += scale.x(p[i]!.x);
    y += scale.y(p[i]!.y!);
  }
  const ax = scale.x(p[last]!.x), ay = scale.y(p[last]!.y!);
  const dx = x / (next - end) - ax;
  const dy = y / (next - end) - ay;
  let winner = start, best = -1;
  for (let i = start; i < end; i++) {
    const b = p[i]!;
    const area = Math.abs(dx * (scale.y(b.y!) - ay) - dy * (scale.x(b.x) - ax));
    if (area > best) {
      best = area;
      winner = i;
    }
  }
  return winner;
}

// Compare measurements before projection can round them to the same pixel.
// A tie keeps the first observation. Emit each chosen ordinal only once.
function envelope(p: Run, start: number, end: number, keep: Retain, edges: boolean) {
  let lo = start, hi = start;
  for (let i = start + 1; i < end; i++) {
    const value = p[i]!.y!;
    if (value < p[lo]!.y!) lo = i;
    if (value > p[hi]!.y!) hi = i;
  }
  const first = Math.min(lo, hi), second = Math.max(lo, hi);
  if (edges) keep(start, start, end);
  if (!edges || (start < first && first < end - 1)) keep(first, start, end);
  if (first !== second && (!edges || (start < second && second < end - 1))) keep(second, start, end);
  if (edges && end - start > 1) keep(end - 1, start, end);
}

// One pass over a sorted run, with no allocation for empty horizontal bins.
function bucketEnvelope(run: Run, keep: Retain, bin: (x: number) => number) {
  let start = 0, bucket = bin(run[0]!.x);
  for (let i = 1; i < run.length; i++) {
    const next = bin(run[i]!.x);
    if (next !== bucket) {
      envelope(run, start, i, keep, true);
      start = i;
      bucket = next;
    }
  }
  envelope(run, start, run.length, keep, true);
}

/** Split spare capacity across runs after reserving their endpoints and extrema.
 * A bucket envelope uses up to four slots including its endpoints. Min/max and LTTB
 * reserve the two run endpoints separately from their interior buckets. */
export function sample<T extends Reading>(runs: readonly (readonly T[])[], sampling: DenseGeometry['sampling'], budget: number,
  scale: Projection, visit: (run: readonly T[]) => Retain) {
  // Even a short run may contain several observations in the same drawing column.
  // Reopen the bucket at each gap, including gaps between points with identical x.
  if (sampling === 'm4-pixel') {
    for (const run of runs) bucketEnvelope(run, visit(run), scale.column);
    return;
  }
  const slots = sampling === 'lttb' ? 1 : 2;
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
    if (sampling === 'bucket-envelope' || sampling === 'm4') {
      const left = run[0]!.x, right = run[n - 1]!.x, count = Math.floor(target / 4);
      bucketEnvelope(run, keep, x => Math.min(count - 1, Math.floor(unit(x, left, right) * count)));
      continue;
    }
    const buckets = Math.floor((target - 2) / slots);
    const edge = (i: number) => 1 + Math.floor(i * (n - 2) / buckets);
    keep(0, 0, 1);
    let last = 0;
    for (let b = 0; b < buckets; b++) {
      const start = edge(b), end = edge(b + 1);
      if (sampling === 'minmax') envelope(run, start, end, keep, false);
      else {
        last = triangle(run, last, start, end, Math.min(n, edge(b + 2)), scale);
        keep(last, start, end);
      }
    }
    keep(n - 1, n - 1, n);
  }
}
