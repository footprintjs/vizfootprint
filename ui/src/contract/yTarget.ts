import { yTargetOwner, type ResolvedChannel } from 'vizfootprint/def';
import type { RenderLayer } from './types.js';

type Layer = { readonly layer: RenderLayer; readonly kind: string };

/** A plain chart can otherwise fall back to a placeholder extent; an independent fold carries no column type. */
export function targetScaleRefusal(y: ResolvedChannel | undefined, layers: readonly Layer[]): string | null {
  if (y?.target === undefined) return null;
  const index = yTargetOwner(y.target, 'y', y.mode, layers.map(({ layer, kind }) => ({
    layerId: layer.layerId, chartKind: kind, bindsY: layer.encodings.y !== undefined,
  })));
  if (typeof index === 'string') return index;
  if (y.mode === 'shared') {
    return y.scale === undefined && y.bounds === undefined ? 'The y target needs a numeric domain. Bind y to placeable numeric values.' : null;
  }
  const owner = layers[index]!;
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
