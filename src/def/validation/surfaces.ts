import type { EncodingSurface } from '../../encoding/index.js';
import type { ColumnInfo } from '../../data/index.js';
import { facetSourceOf } from './facets.js';
import { silenceOfDecl } from '../../data/silence.js';
import { isObject } from '../record.js';
import { withFacetBinding } from '../facet.js';

/** The columns the def alone knows about — declared ones, the absence column, and every initially bound field — all of type `unknown` (types are the provider's). */
export function defColumns(src: Record<string, unknown> | undefined, surfaces: readonly { surface: EncodingSurface }[]): ColumnInfo[] {
  const names = new Set<string>();
  const source = facetSourceOf(src);
  for (const name of Object.keys(source.columns ?? {})) names.add(name);
  for (const field of silenceOfDecl(source.absence ?? []).stateColumns) names.add(field);
  for (const { surface } of surfaces) for (const field of Object.values(surface.initial ?? {})) names.add(field);
  return [...names].map((name) => ({ name, type: 'unknown' }));
}

/** The encoding entries that passed the structural checks above, with their index in `def.encodings` (a malformed entry is already a problem and is not judged). */
export function wellFormedSurfaces(raw: readonly unknown[]): { readonly surface: EncodingSurface; readonly index: number }[] {
  const out: { surface: EncodingSurface; index: number }[] = [];
  raw.forEach((enc, index) => {
    if (!isObject(enc)) return;
    if (typeof enc.viewId !== 'string' || enc.viewId.length === 0 || typeof enc.chartKind !== 'string') return;
    if (!Array.isArray(enc.channels) || !enc.channels.every((c) => typeof c === 'string' && c.length > 0)) return;
    if (enc.initial !== undefined && (!isObject(enc.initial) || Object.values(enc.initial).some((v) => typeof v !== 'string'))) return;
    const surface: EncodingSurface = { viewId: enc.viewId, chartKind: enc.chartKind, channels: enc.channels as string[], ...(enc.initial !== undefined ? { initial: enc.initial as Record<string, string> } : {}) };
    out.push({ surface: withFacetBinding(surface, enc.facet), index });
  });
  return out;
}
