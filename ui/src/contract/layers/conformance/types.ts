import type { RenderEncodings, RenderRow, ResolvedChannel } from '../../types.js';
import type { LayeredLayerSpec } from '../spec.js';

/**
 * ONE CASE A LAYER ADAPTER IS CHECKED ON: the layer as a frame would be handed
 * it (its spec, rows and bindings) and the frame's scales it is drawn on.
 * Everything else is optional, and each optional field is the case's author
 * saying something only they know about these rows.
 */
export interface LayerConformanceCase {
  /** The case's name. The checker draws the case as a layer of this id, so the frame's sentences name it. */
  readonly name: string;
  /** The layer's spec, as a host names it: `kind` is the adapter's, the rest is the adapter's own options. */
  readonly spec: LayeredLayerSpec;
  readonly rows: readonly RenderRow[];
  readonly encodings: RenderEncodings;
  /** The frame's scales (`RenderState.frame`). Absent = the layer draws on its own extents. */
  readonly frame?: Readonly<Record<string, ResolvedChannel>>;
  /** The rows of the update the checker draws after the first draw. Default: the rows without their last one. */
  readonly nextRows?: readonly RenderRow[];
  /** Law 2: these rows hold a value the adapter cannot draw, so it must say so in the frame's warning list. */
  readonly cannotDraw?: boolean;
  /** Law 3: words its description must contain for these rows. */
  readonly words?: readonly string[];
  /**
   * Law 5: a host hover to draw the case under, and how many elements of the
   * layer must then wear the shared hover owner's `data-hovered="all"` and
   * `data-hovered="some"`. Absent = law 5 is skipped for this case, and said so.
   */
  readonly hover?: { readonly keys: readonly string[]; readonly all: number; readonly some: number };
}

/**
 * The checks, one per law of the port (`../README.md`) and two for the
 * mount's life:
 *
 * - `draws`: every case draws, and a throw from any hook is contained in the frame's sentence;
 * - `callbacks` (law 1): acts only through its layer's callbacks, never while drawing or hovering;
 * - `warnings` (law 2): warnings go through the frame's collection, and a value it cannot draw is said;
 * - `words` (law 3): `describe` gives words, and they are the mount's accessible name;
 * - `facts` (law 4): every fact present and well typed, its channels the ones it binds, its extent readable;
 * - `hover` (law 5): a host hover reaches its marks through the shared owner, all or some;
 * - `lifecycle`: mount → update → unmount draws only inside its `<g>`, an update draws what a mount would, and nothing is left behind.
 */
export type LayerConformanceStepName = 'draws' | 'callbacks' | 'warnings' | 'words' | 'facts' | 'hover' | 'lifecycle';

/** One check: whether every case passed it, and the sentence that says so or names each case that did not. */
export interface LayerConformanceStep {
  readonly step: LayerConformanceStepName;
  readonly ok: boolean;
  readonly detail: string;
}

/** What `checkLayerAdapter` found: one step per check, in a fixed order. */
export interface LayerConformanceReport {
  /** True iff every step passed. */
  readonly ok: boolean;
  readonly steps: readonly LayerConformanceStep[];
}
