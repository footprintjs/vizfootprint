import { isFrameChartKind } from '../../charts/VizFrame.js';
import type { RendererCapabilities } from '../types.js';
import type { LayeredLayerSpec } from './spec.js';
import type { LayerAdapter } from './types.js';

/** A spec joined to the adapter that draws it, with the spec as that adapter's `check` gave it back. */
export interface NamedLayer {
  readonly adapter: LayerAdapter;
  readonly spec: unknown;
}

/** Kinds as a sentence lists them, in the order of the list: `line, bar and point`. */
function kindWords(adapters: readonly LayerAdapter[]): string {
  const kinds = adapters.map((adapter) => adapter.kind);
  if (kinds.length === 0) return 'no';
  return kinds.length === 1 ? kinds[0]! : `${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]!}`;
}

/**
 * WHY NO ADAPTER DRAWS THIS KIND, said after `layer "<id>": `. Two cases with
 * two true sentences: one of the library's own frame kinds left out of a list
 * a host passed (the way out is to pass its adapter), and a kind no frame of
 * the library draws (a map, a network, a heatmap and a table own their own
 * frame).
 */
function undrawnKind(kind: string, adapters: readonly LayerAdapter[]): string {
  if (isFrameChartKind(kind)) {
    return `no adapter in this frame's list draws a ${kind} — it draws ${kindWords(adapters)} marks. Pass the ${kind} adapter in this renderer's \`adapters\` option, or draw it on a frame of its own.`;
  }
  return `a ${kind} owns its own frame — a frame draws ${kindWords(adapters)} marks. Draw it on a frame of its own.`;
}

/** What an adapter's `check` made of a spec: the spec it draws from, or its own words of refusal. */
function checked(adapter: LayerAdapter, spec: LayeredLayerSpec): NamedLayer | string {
  const answer = adapter.check(spec);
  return 'refused' in answer ? answer.refused : { adapter, spec: answer.spec };
}

/**
 * THE ADAPTER FOR EACH SPEC, asked once per spec: the first adapter in the
 * list whose kind the spec names, and what its `check` made of the spec — or
 * the words that refuse it. Asked once, so a spec `check` gives back is the
 * same object on every draw, and a layer mounted from it stays mounted.
 */
export function layerNamer(adapters: readonly LayerAdapter[]): (spec: LayeredLayerSpec) => NamedLayer | string {
  const named = new WeakMap<LayeredLayerSpec, NamedLayer | string>();
  return (spec) => {
    const known = named.get(spec);
    if (known !== undefined) return known;
    const adapter = adapters.find((one) => one.kind === spec.kind);
    const answer = adapter === undefined ? undrawnKind(spec.kind, adapters) : checked(adapter, spec);
    named.set(spec, answer);
    return answer;
  };
}

/**
 * A FRAME'S CAPABILITIES: the union of what the marks it was told to draw
 * really do, each answered by its adapter's `facts` (the same claims its own
 * single-mark renderer makes), computed at MOUNT off the specs, never
 * asserted. A frame of bars does not brush; a frame with a line in it does. A
 * spec no adapter draws claims nothing.
 */
export function frameCapabilities(specs: readonly LayeredLayerSpec[], name: (spec: LayeredLayerSpec) => NamedLayer | string): RendererCapabilities {
  const facts = specs.map(name).flatMap((named) => (typeof named === 'string' ? [] : [named.adapter.facts(named.spec, [])]));
  return {
    canBrush: facts.some((f) => f.brush),
    canPointSelect: facts.some((f) => f.point),
    canHighlight: facts.some((f) => f.highlight),
    canReencode: false, // the merged guide's labels are TEXT: a click would have to ask WHICH layer to re-encode
    canPanZoom: false,
    // which layer emits which kind is the layer's own business, and the host reads it off the commit's address
    emissionKinds: [...new Set(facts.flatMap((f) => f.emissionKinds))],
    canLayer: true,
  };
}
