import type { RenderLayer } from '../types.js';
import { attempt, layerRefused, layerThrew } from './failure.js';
import type { Named, NamedLayer } from './named.js';
import type { LayeredLayerSpec } from './spec.js';
import type { LayerAdapter, LayerFacts } from './types.js';

/** A layer the frame draws: its adapter, the spec that adapter's `check` gave back, its facts for these rows and its words. */
export interface FramedLayer {
  readonly layer: RenderLayer;
  readonly kind: string;
  readonly spec: unknown;
  readonly adapter: LayerAdapter;
  readonly facts: LayerFacts;
  /** Its `describe`: the accessible name of its mount. */
  readonly description: string;
}

/** A layer the frame does not draw: the sentence that stands in its place and in the frame's warning collection. */
export interface FailedLayer {
  readonly layer: RenderLayer;
  readonly kind: string;
  readonly failed: string;
}

/** Every layer of a stack, in declaration order, and the ones that draw: only those take part in its scales and refusals. */
export interface Framing {
  readonly entries: readonly (FramedLayer | FailedLayer)[];
  readonly framed: readonly FramedLayer[];
}

/**
 * The definition's own channel for each axis. A layer that leaves one of these
 * unbound simply has no column on that axis (a line drawn with no x, a count
 * whose y is its own); it invents no axis, because every other layer's axis is
 * on the same name — or, for a bar's `category`, on the band the frame already
 * knows how to meet with `x`.
 */
const AXIS_OWN: Readonly<Record<'x' | 'y', readonly string[]>> = Object.freeze({ x: Object.freeze(['x', 'category']), y: Object.freeze(['y']) });

/**
 * LAW 4, SCALE CONTRIBUTIONS: a layer's facts name the channel each axis is
 * bound on, and a stack's axes are where those channels meet — so the channel
 * named must be the one the layer actually binds for that axis. Where it binds
 * none of the axis's own channels, the axis's own channel left unbound is no
 * contribution (a line drawn with no x, a count whose y is its own). Anything
 * else — a channel it does not bind while it binds another for that axis, or a
 * name of its own — would make an axis of nothing and take the axis away from
 * every other layer, so that layer is refused alone. The conformance check
 * (`./conformance`) asks the same rule.
 */
export function unboundChannel(facts: LayerFacts, layer: RenderLayer): string | undefined {
  if (typeof facts.channels !== 'object' || facts.channels === null) return 'facts name no channels for its axes — name the channels its x and y are bound on.';
  for (const axis of ['x', 'y'] as const) {
    const channel = facts.channels[axis];
    if (layer.encodings[channel] !== undefined) continue;
    const bound = AXIS_OWN[axis].find((own) => layer.encodings[own] !== undefined);
    if (bound !== undefined) return `facts put its ${axis} on channel "${String(channel)}", and the layer binds its ${axis} on "${bound}" — name "${bound}".`;
    if (AXIS_OWN[axis].includes(channel)) continue;
    return `facts put its ${axis} on channel "${String(channel)}", and the layer binds no "${String(channel)}" — name a channel the layer binds, or "${axis}" to leave it without one.`;
  }
  return undefined;
}

/** One named layer, asked its facts and its words; a throw, no words or a channel it does not bind fail it alone. The frame's notes layer is asked the same way (`./notes/frame.tsx`). */
export function frameOne(layer: RenderLayer, { adapter, spec }: NamedLayer): FramedLayer | FailedLayer {
  const { kind } = adapter;
  const id = layer.layerId;
  const facts = attempt(id, kind, 'facts', () => adapter.facts(spec, layer.rows, layer.encodings));
  if ('failed' in facts) return { layer, kind, failed: facts.failed };
  const described = attempt(id, kind, 'describe', () => adapter.describe(spec, layer.rows, layer.encodings));
  if ('failed' in described) return { layer, kind, failed: described.failed };
  // law 3: a reader who cannot see the layer is told what it is, in its adapter's words
  if (typeof described.value !== 'string' || described.value.trim() === '') {
    return { layer, kind, failed: layerRefused(id, `the ${kind} adapter describes it in no words — its describe must give a sentence for a reader who cannot see the layer.`) };
  }
  const unbound = unboundChannel(facts.value, layer);
  if (unbound !== undefined) return { layer, kind, failed: layerRefused(id, `the ${kind} adapter's ${unbound}`) };
  return { layer, kind, spec, adapter, facts: facts.value, description: described.value };
}

/**
 * EVERY LAYER WITH THE ADAPTER ITS SPEC NAMES — or the sentence the frame is
 * refused in: a layer with no spec, or a kind no adapter in the list draws,
 * refuses the stack as it always did. What only ONE layer got wrong (its
 * adapter threw, gave no words, or named a channel it does not bind) fails
 * that layer alone; the rest still draw. With no layer left to draw, the
 * first one's sentence refuses the frame.
 */
export function frameLayers(layers: readonly RenderLayer[], specs: Readonly<Record<string, LayeredLayerSpec>> | undefined, name: (spec: LayeredLayerSpec) => Named): Framing | string {
  const entries: (FramedLayer | FailedLayer)[] = [];
  for (const layer of layers) {
    const spec = specs?.[layer.layerId];
    if (spec === undefined) {
      return `layer "${layer.layerId}": no mark was named for it — a frame draws what the def declared, so pass its chartKind in this renderer's \`layers\` option.`;
    }
    const named = name(spec);
    if (typeof named === 'string') return `layer "${layer.layerId}": ${named}`;
    entries.push('checkThrew' in named ? { layer, kind: named.adapter.kind, failed: layerThrew(layer.layerId, named.adapter.kind, 'check', named.checkThrew) } : frameOne(layer, named));
  }
  const framed = entries.filter((entry): entry is FramedLayer => !('failed' in entry));
  if (framed.length === 0) return (entries[0] as FailedLayer).failed;
  return { entries, framed };
}
