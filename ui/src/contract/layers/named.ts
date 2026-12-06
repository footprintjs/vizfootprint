import { isFrameChartKind } from '../../charts/VizFrame.js';
import type { RendererCapabilities } from '../types.js';
import type { LayeredLayerSpec } from './spec.js';
import type { LayerAdapter } from './types.js';

/** A spec joined to the adapter that draws it, with the spec as that adapter's `check` gave it back. */
export interface NamedLayer {
  readonly adapter: LayerAdapter;
  readonly spec: unknown;
}

/** A spec whose adapter's `check` threw: the layer alone fails, in the sentence `failure.ts` gives it once its name is known. */
export interface CheckThrew {
  readonly adapter: LayerAdapter;
  readonly checkThrew: unknown;
}

/** What naming a spec gave: the adapter and its spec, the words that refuse the frame, or a `check` that threw. */
export type Named = NamedLayer | string | CheckThrew;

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

/** What an adapter's `check` made of a spec: the spec it draws from, its own words of refusal, or the value it threw. */
function checked(adapter: LayerAdapter, spec: LayeredLayerSpec): Named {
  let answer: ReturnType<LayerAdapter['check']>;
  try {
    answer = adapter.check(spec);
  } catch (thrown) {
    return { adapter, checkThrew: thrown };
  }
  return 'refused' in answer ? answer.refused : { adapter, spec: answer.spec };
}

/**
 * THE ADAPTER FOR EACH SPEC, asked once per spec: the first adapter in the
 * list whose kind the spec names, and what its `check` made of the spec — or
 * the words that refuse it. Asked once, so a spec `check` gives back is the
 * same object on every draw, and a layer mounted from it stays mounted.
 */
export function layerNamer(adapters: readonly LayerAdapter[]): (spec: LayeredLayerSpec) => Named {
  const named = new WeakMap<LayeredLayerSpec, Named>();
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
 * spec no adapter draws claims nothing, nor does one whose `check` or `facts`
 * threw (the frame says so in words when it draws).
 */
export function frameCapabilities(specs: readonly LayeredLayerSpec[], name: (spec: LayeredLayerSpec) => Named): RendererCapabilities {
  const facts = specs.map(name).flatMap((named) => {
    if (typeof named === 'string' || 'checkThrew' in named) return [];
    try {
      return [named.adapter.facts(named.spec, [], {})];
    } catch {
      return [];
    }
  });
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
