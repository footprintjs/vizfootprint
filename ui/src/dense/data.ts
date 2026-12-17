import type { DenseOptions, DenseRow } from './plot.js';

export interface DenseSnapshot {
  readonly version: number;
  readonly rows: readonly DenseRow[];
}

// The source ordinal is private. It gives each projection a compact ID-to-mark
// lookup without building a second string map for every resize.
export interface Reading extends DenseRow {
  readonly ordinal: number;
}

export function observation({ id, x, y }: Reading): DenseRow {
  return Object.freeze({ id, x, y });
}

function bound(rows: readonly Reading[], x: number, after: boolean) {
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const value = rows[mid]!.x;
    if (value < x || (after && value === x)) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function domain(lo: number, hi: number) {
  return lo <= hi ? Object.freeze([lo, hi]) : undefined;
}

// Keep a single array for the common gap-free case. A scatter need not break
// into separate runs, even when some source observations are missing.
function partition(rows: Reading[], line: boolean, gaps: number) {
  if (rows.length === gaps) return [];
  if (!gaps) return [rows];
  const runs: Reading[][] = [];
  let run: Reading[] | undefined;
  for (const row of rows) {
    if (Number.isFinite(row.y)) {
      if (!run) runs.push(run = []);
      run.push(row);
    } else if (line) run = undefined;
  }
  return runs;
}

export function capture({ rows, version }: DenseSnapshot) {
  if (!Number.isSafeInteger(version) || version < 0) throw new RangeError('Invalid snapshot version');
  const source = new Map<string, Reading>();
  const input: Reading[] = [];
  let ordered = true, last = -Infinity;
  for (const { id, x, y } of rows) {
    if (typeof id !== 'string' || !id || source.has(id)) throw new TypeError('Expected unique nonempty string ids');
    if (!Number.isFinite(x) || (y !== null && typeof y !== 'number')) throw new TypeError('Invalid dense coordinates');
    const row = { id, x, y, ordinal: input.length };
    source.set(id, row);
    input.push(row);
    if (x < last) ordered = false;
    last = x;
  }
  let sorted = ordered ? input : undefined;

  function view(kind: DenseOptions['kind'], left?: number, right?: number) {
    const line = kind === 'line';
    let visible = line ? (sorted ??= input.slice().sort((a, b) => a.x - b.x)) : input;
    if (left !== undefined) {
      visible = visible.slice(bound(visible, left, false), bound(visible, right!, true));
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, gaps = 0;
    for (const { x, y } of visible) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      if (y === null || !Number.isFinite(y)) gaps++;
      else {
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
    return {
      input: visible.length, gaps, runs: partition(visible, line, gaps),
      xDomain: domain(left ?? x0, right ?? x1), yDomain: domain(y0, y1),
    };
  }

  return { version, source, view };
}

export type DenseSource = ReturnType<typeof capture>;
export type DenseView = ReturnType<DenseSource['view']>;
