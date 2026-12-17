import { boundsHold } from '../contains.js';
import type { Point } from './bounds.js';
import type { SearchBox } from '../pointIndex.js';
import { buckets } from './cells.js';

/** Return candidates in drawing order. Apply the exact hit test afterward.
 * A missing index asks the caller to scan the snapshot. The same monotone mapping assigns both ends of every
 * box and the query, so points on a shared boundary see both candidates.
 * Full-height hit columns naturally produce a single row of buckets. */
export function createBoundsCandidates<T extends { readonly bounds: SearchBox }>(entries: readonly T[]) {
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
  const columns = Math.max(1, Math.ceil((right - left) / dx));
  const rows = Math.max(1, Math.ceil((bottom - top) / dy));
  const bounds = { x0: left, y0: top, x1: right, y1: bottom };
  const { col, row, get, add } = buckets<T>(bounds, columns, rows);
  let budget = entries.length * 8;
  for (const entry of entries) {
    const b = entry.bounds;
    const first = col(b.left), last = col(b.right);
    const from = row(b.top), to = row(b.bottom);
    budget -= (last - first + 1) * (to - from + 1);
    if (budget < 0) return undefined;
    for (let y = from; y <= to; y++) {
      for (let x = first; x <= last; x++) {
        if (add(x, y, entry) * 2 > entries.length) return undefined;
      }
    }
  }
  return (at: Point): readonly T[] =>
    boundsHold(bounds, at) ? get(col(at.x), row(at.y)) ?? [] : [];
}
