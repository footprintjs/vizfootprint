import type { ResolvedChannel } from 'vizfootprint/def';
import type { RenderLayer } from './types.js';

type Layer = { readonly layer: RenderLayer; readonly kind: string };

/** A plain chart can otherwise fall back to a placeholder extent; an independent fold carries no column type. */
export function targetScaleRefusal(y: ResolvedChannel | undefined, layers: readonly Layer[]): string | null {
  if (y?.target === undefined) return null;
  if (y.mode === 'shared') {
    return y.scale === undefined && y.bounds === undefined ? 'The y target needs a numeric domain. Supply numeric values or declare y bounds.' : null;
  }
  const owner = layers.find(f => f.layer.layerId === y.target!.layerId && f.layer.encodings.y !== undefined);
  if (y.target.layerId === undefined || owner === undefined) return 'The target needs the layerId of a layer with a bound independent y axis.';
  if (owner.kind === 'bar') return null; // Its rendered y values are counts in the summarized rows.
  const field = owner.layer.encodings.y!;
  let hasNumber = false;
  for (const row of owner.layer.rows) {
    const value = row[field];
    if (value == null) continue;
    if (typeof value !== 'number' || !Number.isFinite(value)) return `The y target on layer "${y.target.layerId}" needs numeric values in "${field}".`;
    if (y.transform !== 'log' || value > 0) hasNumber = true;
  }
  return hasNumber ? null : `The y target on layer "${y.target.layerId}" has no placeable numeric values in "${field}".`;
}
