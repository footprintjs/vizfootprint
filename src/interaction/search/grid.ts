import { radiusBounds, type Bounds, type Point, type Visit } from './bounds.js';
import { buckets } from './cells.js';

/** Visit the center first for nearest queries. Grow a square ring at a time
 * until even the padded distance of the last tie fits inside it. The ring
 * coordinates are integers. No inverse coordinate rounding can skip a tie. */
export function grid(points: readonly Point[], bounds: Bounds): Visit {
  const side = Math.max(1, Math.ceil(Math.sqrt(points.length / 16)));
  const { col, row, add, get } = buckets<number>(bounds, side);
  points.forEach((point, index) => add(col(point.x), row(point.y), index));
  return query => {
    function visit(x: number, y: number) {
      const list = get(x, y);
      if (list) for (const index of list) query.visit(index);
    }
    if (!query.focus) {
      const { x0, x1, y0, y1 } = query.area;
      const left = col(x0), right = col(x1), bottom = row(y1);
      for (let y = row(y0); y <= bottom; y++) {
        for (let x = left; x <= right; x++) visit(x, y);
      }
      return;
    }

    const { x, y } = query.focus;
    const cx = col(x), cy = row(y);
    visit(cx, cy);
    for (let d = 1; ; d++) {
      const area = radiusBounds(x, y, query.limit);
      const left = col(area.x0), right = col(area.x1);
      const top = row(area.y0), bottom = row(area.y1);
      if (cx - d < left && cx + d > right && cy - d < top && cy + d > bottom) return;
      // Horizontal sides own the corners. Vertical sides exclude them.
      for (let i = Math.max(left, cx - d); i <= Math.min(right, cx + d); i++) {
        if (cy - d >= top) visit(i, cy - d);
        if (cy + d <= bottom) visit(i, cy + d);
      }
      for (let j = Math.max(top, cy - d + 1); j <= Math.min(bottom, cy + d - 1); j++) {
        if (cx - d >= left) visit(cx - d, j);
        if (cx + d <= right) visit(cx + d, j);
      }
    }
  };
}
