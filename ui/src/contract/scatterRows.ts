import { EXPORT_ROW_CEILING } from 'vizfootprint/session';
import type { DrawnRows } from './drawnRows.js';

/** The chart can position a date or coerce a cell to zero. Neither turns the original cell into a numeric CSV value. */
export const coercedCoordinate = Symbol('coerced point coordinate');
interface Point { readonly x: number; readonly y: number; readonly [coercedCoordinate]?: true }

export function scatterRows(points: readonly Point[], columns: readonly [string, string], eligible: boolean): DrawnRows | undefined {
  if (!eligible || points.length > EXPORT_ROW_CEILING || points.some(point => point[coercedCoordinate])) return undefined;
  return { columns, coordinates: points.map(point => [point.x, point.y] as const) };
}
