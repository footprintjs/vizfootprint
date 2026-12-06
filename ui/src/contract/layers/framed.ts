import type { RenderLayer } from '../types.js';
import type { NamedLayer } from './named.js';
import type { LayeredLayerSpec } from './spec.js';
import type { LayerAdapter, LayerFacts } from './types.js';

/**
 * One layer with the adapter its spec names, the spec as that adapter's
 * `check` gave it back, and the adapter's answers to every per-kind question
 * the frame asks (`LayerFacts`): which channels its axes are bound on, whether
 * its x is a band, whether its y is a count, and the rest. The frame asks the
 * facts, never the kind's name, so a layer the library did not write is asked
 * exactly what its own five are asked.
 */
export interface FramedLayer {
  readonly layer: RenderLayer;
  readonly kind: string;
  readonly spec: unknown;
  readonly adapter: LayerAdapter;
  readonly facts: LayerFacts;
}

/** Every layer with the adapter its spec names, or the SENTENCE the first layer that cannot be framed gets. */
export function framedLayers(layers: readonly RenderLayer[], specs: Readonly<Record<string, LayeredLayerSpec>> | undefined, name: (spec: LayeredLayerSpec) => NamedLayer | string): readonly FramedLayer[] | string {
  const framed: FramedLayer[] = [];
  for (const layer of layers) {
    const spec = specs?.[layer.layerId];
    if (spec === undefined) {
      return `layer "${layer.layerId}": no mark was named for it — a frame draws what the def declared, so pass its chartKind in this renderer's \`layers\` option.`;
    }
    const named = name(spec);
    if (typeof named === 'string') return `layer "${layer.layerId}": ${named}`;
    framed.push({ layer, kind: named.adapter.kind, spec: named.spec, adapter: named.adapter, facts: named.adapter.facts(named.spec, layer.rows) });
  }
  return framed;
}
