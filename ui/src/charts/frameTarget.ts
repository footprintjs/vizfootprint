import { yTargetOwner } from 'vizfootprint/def';
import type { ChartDomain } from '../primitives/scales.js';
import type { VizFrameLayer } from './VizFrame.js';

/** Give the reference to exactly one layer. Its mark owns the scale that places it. */
export function frameTarget(domain: ChartDomain | undefined, layers: readonly VizFrameLayer[], guide: 'merged' | 'per-layer'): string | ((layer: VizFrameLayer) => ChartDomain) {
  if (domain?.yTarget === undefined) return () => domain ?? {};
  const { yTarget, ...ordinary } = domain;
  const bindings = layers.map(layer => ({ layerId: layer.layerId, chartKind: layer.kind, bindsY: layer.bindsY !== false }));
  // Without a folded span, a direct composition may have several local y scales.
  const mode = guide === 'per-layer' && domain.y === undefined ? 'per-layer' : 'shared';
  const owner = yTargetOwner(yTarget, 'y', mode, bindings);
  if (typeof owner === 'string') return owner;
  return layer => layer === layers[owner] ? domain : ordinary;
}
