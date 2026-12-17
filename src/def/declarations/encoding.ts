import type { ChannelResolution } from './axis.js';
import type { NoteDecl } from '../notes.js';

/**
 * One view's declared VISUAL-ENCODING surface (the `reencode` verb's
 * validation + fold seed; D10 VL vocab). NOT to be confused with
 * `CapabilityDecl.encodings` / `ChartEncoding` (`selection/emission.ts`) — those
 * name the point/interval SELECTION kind a view emits. This names which
 * plot CHANNEL (x/y/color/…) a data field is bound to.
 *
 * A view absent from `DashboardDef.encodings` has no declared encoding
 * surface at all — `reencode` against it is an honest `guard-failed` gap
 * (R14: never guess a channel vocabulary for an undeclared chart kind).
 */
export interface ViewEncodingDecl {
  /** Opt into one chart per discrete field value (Vega-Lite facet / facet_wrap). */
  readonly facet?: import('../facet.js').FacetDecl;
  readonly viewId: string;
  /** Informational VL/Mosaic mark name (e.g. 'point', 'bar', 'line'). Echoed verbatim, never parsed (R12). */
  readonly chartKind: string;
  /** The channels this view's chart kind accepts (e.g. `['x','y','color']` for a scatter). */
  readonly channels: readonly string[];
  /** The channel→field mapping this view starts with — the session fold's ROOT, before any `reencode` commit. */
  readonly initial?: Readonly<Record<string, string>>;
  /**
   * The view's layers, when it draws more than one table on one frame (a
   * node-link: edges under nodes). Each layer names ITS table; an act on a
   * layer lands under the address `viewId~layerId` (`../layerAddress.ts`).
   * A view with no layers is exactly what it was before layers existed.
   */
  readonly layers?: readonly LayerDecl[];
  /**
   * THE FRAME: per CHANNEL, how its scale is resolved across the layers
   * (`../README.md`, "The frame"). Keyed by channel name — `{ y: { mode:
   * 'shared' }, color: { mode: 'independent' } }`.
   *
   * A channel the frame does not name is `shared / union / table / merged` —
   * Wickham's default, because "scales are common across layers" is what makes
   * a stack of layers ONE picture.
   *
   * A LAYERLESS VIEW MAY DECLARE ONE TOO, and this is the law: **a transform is
   * not a resolution, and the frame owns both.** Whether an axis is linear or
   * logarithmic has nothing to do with layers — a plain scatter of mass against
   * radius needs it exactly as much as a stack does — so the frame is legal on
   * any view and the refusal narrows to the one key that needs layers: `mode`,
   * refused by name on a view with no layers (`shared` versus `independent` is
   * meaningless with one layer), while `transform`, `zero`, `zeroGuide` and
   * `bounds` are legal there.
   * A ZERO GUIDE is declared here for the same reason: it is furniture of an
   * AXIS, and the frame is where an axis is said (see
   * {@link ChannelResolution.zeroGuide} — named for zero and not for the
   * centre, and declared rather than automatic).
   *
   * NO SECOND TYPE IS MINTED: a layerless frame entry is the same
   * {@link ChannelResolution}, judged with `mode` refused, and the view itself
   * is judged as its own one implicit layer (`../layers.ts`, `validateFrame`).
   */
  readonly frame?: Readonly<Record<string, ChannelResolution>>;
  /**
   * NOTES ON THE CHART: words placed on the frame's own axes, declared as data
   * (`../notes.ts`, the one owner of their laws) — a label at a place, an arrow
   * from a label to a place, a shaded region over a range of one axis. Drawn by
   * the frame of layers, above its data layers, so only a view with `layers`
   * takes them in this version. Covered by the revision like the rest of the
   * definition; no act writes them.
   */
  readonly notes?: readonly NoteDecl[];
}

/**
 * One layer of a view — the same encoding surface a view declares, plus the
 * table it reads. `table` is required: a layer exists to name one. Its
 * `channels` and `initial` are judged by the encoding rules against THAT
 * table's columns, never the default table's. `label` is prose for the
 * layer's actor meta; `layerId` may not wear the layer marker.
 */
export interface LayerDecl {
  readonly layerId: string;
  readonly table: string;
  /** Informational mark name, echoed verbatim (the view-level `chartKind` precedent). */
  readonly chartKind: string;
  readonly channels: readonly string[];
  readonly initial?: Readonly<Record<string, string>>;
  readonly label?: string;
}
