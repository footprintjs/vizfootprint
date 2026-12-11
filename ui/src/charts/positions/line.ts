import type { LinePoint } from '../VizLine.js';
import { missingPosition } from './missing.js';

export function lineXMissing(point: LinePoint): boolean {
  if ('cell' in point) return missingPosition(point.cell);
  if ('at' in point) return missingPosition(point.at);
  return missingPosition('date' in point ? point.date : point.category);
}

/** An unplaceable x splits only its own series, in input order, before drawable positions are sorted. */
export function lineSections() {
  const sections = new Map<string | undefined, number>();
  return (point: LinePoint) => {
    const section = sections.get(point.series) ?? 0;
    if (!lineXMissing(point)) return section;
    sections.set(point.series, section + 1);
    return undefined;
  };
}
