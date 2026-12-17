import { holdsLayerMarker, layerAddress } from 'vizfootprint/def';
import type { RecordKey } from './links/types.js';

export interface Observation {
  readonly key: RecordKey;
  readonly label: string;
  readonly value: number;
}
export interface Binding {
  readonly id: string;
  readonly category: string;
  readonly value: string;
  readonly unit: string;
}
export type Domain = readonly [number, number];

export function address(view: string, layer: string): string {
  const id = layerAddress(view, layer);
  if (!view.trim() || !layer.trim() || holdsLayerMarker(view) || holdsLayerMarker(layer) || id.length > 160)
    throw new Error('Expected a view and layer with distinct, valid names.');
  return id;
}

export function cell(row: object, field: string): unknown {
  return Object.getOwnPropertyDescriptor(row, field)?.value;
}
export function token(value: unknown): value is RecordKey {
  return typeof value === 'string' ? !!value.trim() : typeof value === 'number' && Number.isFinite(value);
}

/** Bind once. No row references, unbound fields or getters enter the drawing. */
export function observations(rows: readonly object[], keyField: string, layer: Binding, domain?: Domain) {
  const keys = new Set<RecordKey>();
  const marks: Observation[] = [];
  for (const row of rows) {
    const key = cell(row, keyField);
    const category = cell(row, layer.category);
    const value = cell(row, layer.value);
    if (!token(key) || !token(category) || typeof value !== 'number' || !Number.isFinite(value) ||
      (domain && (value < domain[0] || value > domain[1]))) continue;
    if (keys.has(key)) throw new Error('A layer requires one stable key per visible observation.');
    keys.add(key);
    marks.push({ key, label: String(category), value });
  }
  return { marks, omitted: rows.length - marks.length };
}

export function valueDomain(layers: readonly { marks: readonly Observation[] }[], fixed?: Domain, guide?: number): Domain {
  let lo = 0, hi = 0;
  if (guide !== undefined) {
    if (!Number.isFinite(guide) || (fixed && (guide < fixed[0] || guide > fixed[1])))
      throw new Error('A guide needs a finite value on the scale.');
    lo = Math.min(0, guide);
    hi = Math.max(0, guide);
  }
  if (fixed) [lo, hi] = fixed;
  else {
    for (const { marks } of layers) for (const { value } of marks) {
      lo = Math.min(lo, value);
      hi = Math.max(hi, value);
    }
    if (hi === lo) hi = 1;
  }
  if (!Number.isFinite(hi - lo) || hi <= lo) throw new Error('Expected an increasing finite domain.');
  return [lo, hi];
}
