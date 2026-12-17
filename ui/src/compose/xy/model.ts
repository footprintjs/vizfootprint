import { holdsLayerMarker } from 'vizfootprint/def';
import type { RecordKey } from '../links/types.js';
import { cell, token, type Domain } from '../model.js';
import type { XYPlotProps } from './types.js';

export interface Sample {
  readonly key: RecordKey;
  readonly x: number;
  readonly y: number;
  readonly low: number;
  readonly high: number;
  readonly join: boolean;
}

function fits(value: unknown, domain?: Domain): value is number {
  return typeof value === 'number' && Number.isFinite(value)
    && (!domain || (value >= domain[0] && value <= domain[1]));
}

function span(lo: number, hi: number): Domain {
  if (lo < hi) return [lo, hi];
  if (lo === Infinity || lo === 0) return [0, 1];
  return lo < 0 ? [lo, 0] : [0, hi];
}

/** Capture scalars once from the bound columns. Never interpolate through an omitted row. */
export function samples({ id, title, data, keyField, x, y, unit, ribbon, guide, domain }: XYPlotProps) {
  if (holdsLayerMarker(id) || id.length > 160 ||
    [id, title, unit, keyField, x, y, ribbon.label, ribbon.low, ribbon.high].some(s => !s.trim()))
    throw new Error('Expected a valid plot ID and nonempty titles, fields and unit.');
  for (const d of [domain?.x, domain?.y]) {
    if (d && !(Number.isFinite(d[0]) && Number.isFinite(d[1]) && d[0] < d[1]))
      throw new Error('Both axes require finite increasing bounds.');
  }
  if (guide && (!guide.label.trim() || !fits(guide.value, domain?.y)))
    throw new Error('A guide needs a label and a finite value on the scale.');

  const keys = new Set<RecordKey>();
  const points: Sample[] = [];
  let low = Infinity, high = -Infinity;
  let join = false;
  for (const row of data) {
    const key = cell(row, keyField);
    const at = cell(row, x);
    const value = cell(row, y);
    const a = cell(row, ribbon.low);
    const b = cell(row, ribbon.high);
    if (!token(key) || !fits(at, domain?.x) || !fits(value) ||
      !fits(a, domain?.y) || !fits(b, domain?.y) || a > value || value > b) {
      join = false;
      continue;
    }
    if (keys.has(key)) throw new Error('Each visible observation needs a unique key.');
    if (points.length && at <= points[points.length - 1]!.x)
      throw new Error('Arrange observations by strictly increasing x.');
    points.push({ key, x: at, y: value, low: a, high: b, join });
    join = true;
    keys.add(key);
    low = Math.min(low, a);
    high = Math.max(high, b);
  }
  const xDomain = domain?.x ?? span(points[0]?.x ?? Infinity, points.at(-1)?.x ?? -Infinity);
  const yDomain = domain?.y ?? span(Math.min(low, guide?.value ?? Infinity), Math.max(high, guide?.value ?? -Infinity));
  return { points, xDomain, yDomain, omitted: data.length - points.length,
    lowest: points.length ? low : undefined, highest: points.length ? high : undefined };
}
