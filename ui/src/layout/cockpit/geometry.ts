import type { CSSProperties } from 'react';
import type { LayoutPreset } from '../../adapter/types.js';
import type { FlowRoom } from '../flowRows.js';
import { gridColumns } from '../gridColumns.js';
import type { CockpitChart } from './props.js';

/**
 * The least height a focus-rail thumbnail's chart is drawn at before it is scaled down to its slot
 * (`ChartFrame` · `thumbnail`), its width growing in the slot's shape and never under the chart's own
 * `minWidth`. 160 px holds the plot charts' height floors with a few notes, a key or a legend (the tallest
 * named in `charts/refusal`, a grouped bar's, is 120 px). A chart that needs more (a heatmap of many rows)
 * declares `minHeight` and is drawn that tall; a chart still refused on the rail is one whose host
 * declared less than it needs, and it shows its refusal scaled.
 */
export const THUMBNAIL_DRAW_HEIGHT = 160;

export const PRESETS: readonly LayoutPreset[] = ['flow', 'grid', 'focus'];

export const PRESET_LABELS: Readonly<Record<LayoutPreset, string>> = { flow: 'Flow', grid: 'Grid', focus: 'Focus' };

/** `order` first (ids that exist, in the saved sequence), then the rest in consumer order. */
export function orderCharts(charts: readonly CockpitChart[], order: readonly string[]): CockpitChart[] {
  const byId = new Map(charts.map((c) => [c.id, c]));
  const head = order.map((id) => byId.get(id)).filter((c): c is CockpitChart => c !== undefined);
  const placed = new Set(head.map((c) => c.id));
  return [...head, ...charts.filter((c) => !placed.has(c.id))];
}

/** Move `dragId` to `targetId`'s ORIGINAL position (the drop gesture's new order). */
export function reorderIds(ids: readonly string[], dragId: string, targetId: string): string[] {
  const at = ids.indexOf(targetId);
  const next = ids.filter((id) => id !== dragId);
  next.splice(at, 0, dragId);
  return next;
}

/** The charts band's grid template for a preset (mobile CSS overrides to the carousel regardless). */
export function bandStyle(preset: LayoutPreset, charts: readonly CockpitChart[], room: FlowRoom | undefined): CSSProperties {
  const n = charts.length;
  if (preset === 'grid' && n > 1) {
    // equal cells, two rows once there are 3+ charts (2×N); a pair sits side by side — and a column never
    // narrower than a declared chart in it needs, with fewer columns when those do not fit (`./gridColumns.ts`)
    const { cols, least } = gridColumns(charts, room);
    const rows = Math.ceil(n / cols);
    return {
      gridTemplateColumns: least.every((w) => w === 0)
        ? `repeat(${cols}, minmax(0, 1fr))`
        : least.map((w) => (w === 0 ? 'minmax(0, 1fr)' : `minmax(${String(w + room!.chrome)}px, 1fr)`)).join(' '),
      gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
    };
  }
  if (preset === 'focus' && n > 1) {
    // one maximized row + a rail of HOMES (bounded so it can never squeeze the
    // hero). `n` columns and not `n - 1`: every cell has a home, INCLUDING the
    // lifted one, whose home shows a marker instead of a picture. That is the
    // stated price of the slot law — see `./arrangement.ts`.
    return {
      gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
      gridTemplateRows: 'minmax(0, 1fr) minmax(84px, 16%)',
    };
  }
  // flow — the weighted band (and the degenerate 0/1-chart case for every preset)
  return { gridTemplateColumns: charts.map((c) => `minmax(0, ${c.weight ?? 1}fr)`).join(' ') };
}

/**
 * The flow band wrapped onto rows (`./flowRows.ts`): each cell's place as CSS variables the desktop
 * stylesheet reads (`[data-flow-rows]` in styles.css — the mobile carousel never reads them). A cell grows
 * from a basis one pixel under its weighted share of its row, so its row never overflows onto the next,
 * and takes its row's share of the band's height.
 */
export function flowCellStyles(charts: readonly CockpitChart[], rows: readonly number[], room: FlowRoom): CSSProperties[] {
  const styles: CSSProperties[] = [];
  let start = 0;
  for (const length of rows) {
    const row = charts.slice(start, start + length);
    const total = row.reduce((sum, c) => sum + (c.weight ?? 1), 0);
    for (const c of row) {
      styles.push({
        '--vzf-flow-grow': String(c.weight ?? 1),
        '--vzf-flow-basis': `calc((100% - ${String(room.gap * (length - 1))}px) * ${String((c.weight ?? 1) / total)} - 1px)`,
        '--vzf-flow-height': `calc((100% - ${String(room.gap * (rows.length - 1))}px) / ${String(rows.length)})`,
      } as CSSProperties);
    }
    start += length;
  }
  return styles;
}
