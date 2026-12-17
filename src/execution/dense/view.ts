import { sample, unit, type Projection } from './sample.js';

export interface DenseReading {
  readonly x: number;
  readonly y: number | null;
  readonly ordinal: number;
}

/** Validated plotting options, with sampling and budget defaults resolved. */
export interface DenseGeometry {
  readonly width: number;
  readonly height: number;
  readonly kind: 'line' | 'scatter';
  readonly sampling: 'none' | 'minmax' | 'lttb' | 'm4' | 'm4-pixel';
  readonly budget: number;
  readonly left?: number;
  readonly right?: number;
}

const INSET = 6;
const span = (size: number) => size - 2 * INSET;

/** Pixel M4 reserves four positions per drawable column. Gaps can split a column. */
export function defaultDenseBudget(width: number, sampling: DenseGeometry['sampling']): number {
  return sampling === 'm4-pixel' ? 4 * span(width) : width;
}

export interface DenseView<T extends DenseReading> {
  readonly input: number;
  readonly gaps: number;
  readonly runs: readonly (readonly T[])[];
  readonly xDomain?: readonly number[];
  readonly yDomain?: readonly number[];
}

function bound(rows: readonly DenseReading[], x: number, after: boolean) {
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
function partition<T extends DenseReading>(rows: T[], line: boolean, gaps: number) {
  if (rows.length === gaps) return [];
  if (!gaps) return [rows];
  const runs: T[][] = [];
  let run: T[] | undefined;
  for (const row of rows) {
    if (Number.isFinite(row.y)) {
      if (!run) runs.push(run = []);
      run.push(row);
    } else if (line) run = undefined;
  }
  return runs;
}

/** Keep a stable line order across windows without disturbing scatter order. */
export function denseViews<T extends DenseReading>(input: T[], ordered: boolean) {
  let sorted = ordered ? input : undefined;

  function view(kind: DenseGeometry['kind'], left?: number, right?: number): DenseView<T> {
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

  return view;
}

/** Visit displayed centers and their half-open source ranges in drawing order. */
export function projectDense<T extends DenseReading>(
  { runs, xDomain, yDomain }: DenseView<T>,
  { width, height, sampling, budget }: DenseGeometry,
  visit: (run: readonly T[]) => (row: T, x: number, y: number, start: number, end: number) => void,
) {
  const [left, right] = xDomain ?? [], [low, high] = yDomain ?? [];
  const columns = span(width);
  const x = (value: number) => INSET + columns * unit(value, left!, right!);
  const scale: Projection = {
    x,
    y: value => height - INSET - span(height) * unit(value, low!, high!),
    // Every run shares the plot's grid. The inclusive right bound belongs to its last column.
    column: value => Math.min(columns - 1, Math.floor(x(value)) - INSET),
  };
  sample(runs, sampling, budget, scale, run => {
    const emit = visit(run);
    return (index, start, end) => {
      const row = run[index]!;
      emit(row, scale.x(row.x), scale.y(row.y!), start, end);
    };
  });
}
