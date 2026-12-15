import { rowIdText } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import { matchEmission } from '../../primitives/pointSelect.js';
import { compileSpatialFilter } from './compile.js';
import type { SpatialGeometry, SpatialRefusal, SpatialRequest } from './types.js';

export interface SpatialKeyLayer {
  readonly id: string;
  /** Column containing these unique, typed keys in the layer's own session table. */
  readonly field: string;
  /** Only a complete authorized source can yield an exact key set. */
  readonly complete: true;
  readonly records: readonly { readonly key: string | number; readonly geometry: SpatialGeometry }[];
}

export type SpatialSelection = SpatialRefusal | {
  readonly ok: true;
  readonly count: number;
  readonly emission: ChartEmission;
};

export const spatialKeyLimit = 8192;
const within = (s: string) => typeof s === 'string' && s.length <= 256 && !!s.trim();

function positions(checked: SpatialGeometry): number {
  if (checked.type === 'Point') return 1;
  if (checked.type === 'LineString') return checked.coordinates.length;
  const parts = checked.type === 'Polygon' ? [checked.coordinates] : checked.coordinates;
  let total = 0;
  for (const polygon of parts) for (const ring of polygon) total += ring.length;
  return total;
}

/** Derive one ordinary match request. Only the session can authorize and commit it. */
export function spatialKeySelection(input: SpatialRequest, layer: SpatialKeyLayer): SpatialSelection {
  const filter = compileSpatialFilter(input);
  if (!filter.ok) return filter;
  if (filter.request.layers.length !== 1 || filter.request.layers[0] !== layer?.id) {
    return { ok: false, reason: 'Choose exactly one matching layer' };
  }
  const { field, complete, records } = layer;
  if (!within(field) || complete !== true || !Array.isArray(records)) return { ok: false, reason: 'Incomplete key layer' };
  const exceeded = { ok: false, reason: 'Spatial key layer exceeds the local budget' } as const;
  if (records.length > spatialKeyLimit) return exceeded;
  const seen = new Set<string>();
  const keys: (string | number)[] = [];
  let used = 0;
  for (const record of records) {
    const key = record?.key;
    const id = rowIdText(key);
    if (id === undefined || !within(id) || typeof key === 'bigint' || seen.has(id)) {
      return { ok: false, reason: 'Invalid or duplicate spatial key' };
    }
    seen.add(id);
    const geometry = record.geometry;
    const test = filter.test(geometry);
    if (!test.ok) return test;
    used += positions(geometry);
    if (used > spatialKeyLimit) return exceeded;
    if (test.matches) keys.push(key);
  }
  if (!keys.length) return { ok: false, reason: 'no-matches' };
  return { ok: true, count: keys.length, emission: matchEmission(field, Object.freeze(keys)) };
}
