import { TICK_CHAR_PX } from '../../primitives/scales.js';

export interface PlotBox { left: number; right: number; top: number; bottom: number }
export interface LabelPoint { x: number; y: number; text?: string; kept: boolean }
export interface Caption { x: number; y: number; width: number }

// A sparse grid reserves the dots first. A label tests only the cells it would
// paint, so coincident points do not compare every label with all previous ones.
const CELL = 8;
export const DOT_RADIUS = 4;
const GAP = DOT_RADIUS + CELL + 1;
const HALF_HEIGHT = 7;
function cells(box: PlotBox): string[] {
  const keys: string[] = [];
  const col = Math.floor(box.left / CELL);
  const row = Math.floor(box.top / CELL);
  for (let dy = 0; dy <= Math.floor(box.bottom / CELL) - row; dy++) {
    for (let dx = 0; dx <= Math.floor(box.right / CELL) - col; dx++) keys.push((col + dx) + ',' + (row + dy));
  }
  return keys;
}

export function placeCaptions(points: readonly LabelPoint[], plot: PlotBox): (Caption | undefined)[] {
  const placed: (Caption | undefined)[] = new Array(points.length);
  const occupied = new Set<string>();
  const inside = points.map(({ x, y }) => Number.isFinite(x) && Number.isFinite(y) && x >= plot.left && x <= plot.right && y >= plot.top && y <= plot.bottom);
  points.forEach(({ x, y }, i) => {
    if (!inside[i]) return;
    const bounds = { left: x - DOT_RADIUS, right: x + DOT_RADIUS, top: y - DOT_RADIUS, bottom: y + DOT_RADIUS };
    for (const key of cells(bounds)) occupied.add(key);
  });
  // In each pass keep input order. Faded points cannot displace a bright one.
  for (const kept of [true, false]) {
    points.forEach(({ x, y, text, kept: bright }, i) => {
      if (!inside[i] || text === undefined || bright !== kept) return;
      const width = Array.from(text).length * TICK_CHAR_PX;
      const top = Math.max(plot.top, Math.min(y - HALF_HEIGHT, plot.bottom - 2 * HALF_HEIGHT));
      if (top + 2 * HALF_HEIGHT > plot.bottom) return;
      for (const left of [x + GAP, x - GAP - width]) {
        const right = left + width;
        if (left < plot.left || right > plot.right) continue;
        const keys = cells({ left, right, top, bottom: top + 2 * HALF_HEIGHT });
        if (keys.some(key => occupied.has(key))) continue;
        for (const key of keys) occupied.add(key);
        placed[i] = { x: left, y: top + HALF_HEIGHT + 3, width };
        return;
      }
    });
  }
  return placed;
}
