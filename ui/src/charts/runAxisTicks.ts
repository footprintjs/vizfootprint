import type { NumberFormat } from '../primitives/numberFormat.js';
import { TICK_CHAR_PX } from '../primitives/scales.js';

interface Position {
  readonly at: number;
  readonly key: string;
}

/** Keep both ends and include the middle tick when its label fits between them. */
export function runAxisTicks(
  positions: readonly Position[],
  x: (at: number) => number,
  format?: NumberFormat,
) {
  const tickWidth = (position: Position): number =>
    format ? Math.max(62, format(position.at).length * TICK_CHAR_PX) : 62;
  const tickSpecs: { key: string; at: number; anchor: 'start' | 'middle' | 'end' }[] = [];
  if (positions.length > 0) {
    const first = positions[0]!;
    const last = positions[positions.length - 1]!;
    tickSpecs.push({ ...first, anchor: positions.length === 1 ? 'middle' : 'start' });
    if (positions.length > 2) {
      const mid = positions[Math.round((positions.length - 1) / 2)]!;
      const fits =
        x(mid.at) - tickWidth(mid) / 2 > x(first.at) + tickWidth(first) + 8 &&
        x(mid.at) + tickWidth(mid) / 2 < x(last.at) - tickWidth(last) - 8;
      if (fits) tickSpecs.push({ ...mid, anchor: 'middle' });
    }
    if (positions.length > 1) tickSpecs.push({ ...last, anchor: 'end' });
  }
  return tickSpecs;
}
