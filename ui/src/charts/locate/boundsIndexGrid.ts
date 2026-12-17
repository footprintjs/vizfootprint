import type { SvgBox } from './answer.js';
import { rectHolds, type SvgPoint } from './press.js';

export interface Bounded<T> {
  readonly mark: T;
  readonly bounds: SvgBox;
}

/** A grid in SVG units. The same monotone mapping assigns both ends of every
 * box and the query, so points on a shared boundary see both candidates.
 * Full-height hit columns naturally produce a single row of buckets. */
export function gridFor<T>(entries: readonly Bounded<T>[]) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  let widths = 0, heights = 0;
  for (const { bounds: b } of entries) {
    left = Math.min(left, b.left);
    top = Math.min(top, b.top);
    right = Math.max(right, b.right);
    bottom = Math.max(bottom, b.bottom);
    widths += b.right - b.left;
    heights += b.bottom - b.top;
  }

  // Large cells avoid copying wide shapes across a fine grid. Cap the work
  // even if a few shapes cover the viewport or almost every mark overlaps.
  const side = Math.min(128, Math.ceil(Math.sqrt(entries.length)));
  const dx = Math.max((right - left) / side, widths / entries.length);
  const dy = Math.max((bottom - top) / side, heights / entries.length);
  if (!(dx > 0 && dy > 0 && Number.isFinite(dx + dy))) return undefined;
  const col = (x: number) => Math.min(side - 1, Math.floor((x - left) / dx));
  const row = (y: number) => Math.min(side - 1, Math.floor((y - top) / dy));
  const cells: Bounded<T>[][] = [];
  let budget = entries.length * 8;
  for (const entry of entries) {
    const b = entry.bounds;
    const first = col(b.left), last = col(b.right);
    const from = row(b.top), to = row(b.bottom);
    budget -= (last - first + 1) * (to - from + 1);
    if (budget < 0) return undefined;
    for (let y = from; y <= to; y++) {
      for (let x = first; x <= last; x++) {
        const cell = cells[y * side + x] ??= [];
        cell.push(entry);
        if (cell.length * 2 > entries.length) return undefined;
      }
    }
  }
  const extent = { left, top, right, bottom };
  return (at: SvgPoint): readonly Bounded<T>[] =>
    rectHolds(extent, at) ? cells[row(at.y) * side + col(at.x)] ?? [] : [];
}
