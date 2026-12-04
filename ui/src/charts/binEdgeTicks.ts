import type { NumberFormat } from '../primitives/numberFormat.js';
import { TICK_CHAR_PX } from '../primitives/scales.js';

interface BinEdges {
  readonly x0: number | string;
  readonly x1: number | string;
  readonly p0: number;
  readonly p1: number;
}

/** Keep the last edge, and leave room for the text the host actually draws. */
export function binEdgeTicks(
  bins: readonly BinEdges[],
  place: (position: number) => number,
  width: number,
  text: (edge: number | string) => string,
  format?: NumberFormat,
): { pos: number; label: string }[] {
  if (bins.length === 0) return [];
  const last = bins[bins.length - 1]!;
  let room = typeof bins[0]!.x0 === 'string' ? 68 : 44;
  if (format && typeof bins[0]!.x0 === 'number') {
    for (const bin of bins) room = Math.max(room, text(bin.x0).length * TICK_CHAR_PX + 8);
    room = Math.max(room, text(last.x1).length * TICK_CHAR_PX + 8);
  }
  const fit = Math.max(2, Math.floor(width / room));
  const step = Math.max(1, Math.ceil((bins.length + 1) / fit));
  const ticks = [];
  for (let i = 0; i < bins.length; i += step) {
    const bin = bins[i]!;
    if (Math.abs(place(bin.p0) - place(last.p1)) >= room) ticks.push({ pos: bin.p0, label: text(bin.x0) });
  }
  ticks.push({ pos: last.p1, label: text(last.x1) });
  return ticks;
}
