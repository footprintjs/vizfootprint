import { denseViews, type DenseView as View } from '../execution/dense/index.js';

export interface DenseRow {
  readonly id: string;
  readonly x: number;
  readonly y: number | null;
}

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
  return { version, source, input, ordered, view: denseViews(input, ordered) };
}

export type DenseSource = ReturnType<typeof capture>;
export type DenseView = View<Reading>;
