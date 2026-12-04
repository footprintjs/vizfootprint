import type { ChartDomain } from '../primitives/scales.js';
import type { VizFrameLayer } from './VizFrame.js';

/** Give the reference to exactly one layer. Its mark owns the scale that places it. */
export function frameTarget(domain: ChartDomain | undefined, layers: readonly VizFrameLayer[], guide: 'merged' | 'per-layer'): string | ((layer: VizFrameLayer) => ChartDomain) {
  if (domain?.yTarget === undefined) return () => domain ?? {};
  const { yTarget, ...ordinary } = domain;
  const eligible = layers.filter(layer => layer.bindsY !== false);
  if (yTarget.layerId === undefined && guide === 'per-layer' && domain.y === undefined && eligible.length > 1) {
    return 'Name the target layerId to choose its y scale.';
  }
  const owner = yTarget.layerId === undefined ? eligible.at(-1) : eligible.find(layer => layer.layerId === yTarget.layerId);
  if (owner === undefined) return 'The target needs a layer with a bound y scale.';
  return layer => layer === owner ? domain : ordinary;
}
