import type { FramePad } from '../../charts/VizFrame.js';
import type { FrameSeriesKey } from '../../charts/lineLegend/frameKey.js';
import type { MarkDraw } from '../markDraw.js';
import type { EmissionKind, RenderRow } from '../types.js';
import type { LayeredLayerSpec } from './spec.js';

/** What the fold made of a column (`scaleKindOf`, `vizfootprint/def`): a number, a date or a category. */
export type ColumnScale = 'quantitative' | 'temporal' | 'categorical';

/** An adapter's answer to the options it was handed: the spec it draws from, or the sentence that refuses them. A refusal is said, never dropped. */
export type LayerCheck<Spec> = { readonly spec: Spec } | { readonly refused: string };

/**
 * The sentences a layer is refused in that only its own kind can say. Each is
 * ABSENT where the frame has nothing to refuse for this mark, so a key's
 * presence is also the fact (a point carries `onBand` because it draws no band).
 */
export interface LayerRefusals {
  /** Its x landed on a band, which it does not draw. `apart` is the stack's extra way out (`, or give it a frame of its own`), empty for a view alone. */
  readonly onBand?: (subject: string, column: string, apart: string) => string;
  /** A logarithmic y was asked of a y it draws as a length. */
  readonly logY?: (subject: string) => string;
  /** It would stand on a band another layer shares, and it orders its slots by its own rows. */
  readonly sharedBand?: (subject: string, other: string) => string;
}

/**
 * WHAT THE FRAME ASKS ABOUT A LAYER: every per-kind question the frame used to
 * answer with a `kind === '…'` test, answered by the adapter instead, so a
 * layer the library did not write is a full citizen of the frame.
 */
export interface LayerFacts {
  /** The channels its x and y are bound on (a bar's x is its `category`, or `x` where the layer binds that): the ones the layer binds, or that axis's own channel left unbound. */
  readonly channels: { readonly x: string; readonly y: string };
  /** Where its x sits: on a band whatever its column (`'band'`), on what the fold made of the column it binds (`'column'`), or on a run whatever its column, with the reason said in a refusal (`{ run }`). */
  readonly x: 'band' | 'column' | { readonly run: string };
  /** Its y is a count, a length read from zero. */
  readonly countY: boolean;
  /** The margin it keeps around its plot; the frame's margin is the union of its layers'. */
  readonly pad: FramePad;
  /** It draws a brush, as its own single-mark renderer would declare it (`canBrush`). */
  readonly brush: boolean;
  /** It selects by a tap (`canPointSelect`). */
  readonly point: boolean;
  /** It draws a highlight with this spec (`canHighlight`); may depend on the spec, never on rows. */
  readonly highlight: boolean;
  /** The kinds its gestures emit. */
  readonly emissionKinds: readonly EmissionKind[];
  /** Which edge of a two-scale frame its own y may take: either, only the first (the left), or neither. */
  readonly ySide: 'either' | 'first' | 'none';
  /** The column scales its declared `interval` drag can be drawn over. */
  readonly brushScales: readonly ColumnScale[];
  /** The channels it draws a zero guide on. */
  readonly zeroGuideChannels: readonly string[];
  /** With this spec, a split into series lays its legend inside its own box (a line's default legend). */
  readonly legendInBox: boolean;
  /**
   * It reads its x column's own date strings: with no folded scale it places the column's own cells
   * (its own extent), and it selects a date range over them. So the frame's date-order note names its
   * cells, and says what a selected range does with them (a line): reads each as the moment it is.
   */
  readonly dateText: boolean;
  readonly refusals: LayerRefusals;
  /**
   * LAW 4, WHAT IT ADDS TO A SHARED SCALE besides its rows: one {@link ExtentMark}
   * per thing it draws by data value (a note's coordinates — a number, a
   * category, a date as the axis reads dates). The frame widens a shared number
   * or date axis that declares no bounds to reach the marks it can DRAW, so the
   * layer is never clipped silently (the Vega-Lite `datum` rule, Observable
   * Plot's reference marks). A mark with any value its axis cannot place moves
   * no axis at all; a category a band does not hold is not added (a band is the
   * data's). Absent = its rows are all it places.
   */
  readonly extent?: readonly ExtentMark[];
}

/**
 * ONE THING A LAYER DRAWS BY ITS DATA VALUES, as law 4 reads it: every value
 * it places on each axis (a text's place, an arrow's two ends, a region's
 * range). It is drawn whole or not at all, so it widens a scale only when every
 * value it names can be placed (`./extent.ts` · `widenedFrame`).
 */
export interface ExtentMark {
  readonly x?: readonly (number | string)[];
  readonly y?: readonly (number | string)[];
}

/**
 * WHAT THE FRAME HANDS A MOUNTED LAYER beside its draw: the one way its words
 * reach the frame's warning collection (law 2). An adapter never draws a
 * warning inside its own box.
 */
export interface LayerContext {
  /** A metadata-only dashboard sets false. Do not register a measurement reader in that scope. */
  readonly includeValues?: boolean;
  /** This layer's warnings, as sentences. Each call replaces the last; `[]` clears them. The frame lists them under this layer. */
  report(warnings: readonly string[]): void;
}

/** A committed layer's approved description. No gestures, DOM references or row objects. */
export interface LayerSummary {
  readonly marks: number;
  readonly omitted: number;
  readonly partial?: true;
  readonly details?: Readonly<Record<string, string | number | boolean>>;
}

/** A mounted layer: redrawn with each new draw, removed on unmount. */
export interface LayerMount {
  update(draw: MarkDraw): void;
  unmount(): void;
  /** Opt into dashboard descriptions. Called after a successful paint, only for an enrolled frame. */
  summary?(): LayerSummary;
}

/** What a series key is built from: the layer's rows and bindings, the scales it is drawn on, its fold and its voice. */
export type LayerKeyDraw = Pick<MarkDraw, 'layerId' | 'rows' | 'encodings' | 'domain' | 'selection' | 'callbacks' | 'frame'>;

/**
 * ONE MARK KIND OF A FRAME, as an adapter: the port a frame layer is drawn
 * through. Framework-free, like the whole-chart port (`Renderer`): `mount`
 * draws into the SVG `<g>` the frame gives it, which spans the layer's box
 * (its pad included) at one user unit per pixel. The library's own five kinds
 * are adapters too (`defaultLayerAdapters`), so a consumer's adapter is asked
 * exactly what they are asked.
 *
 * `facts` is asked with the layer's rows on every draw, and with no rows when
 * the frame states its capabilities at mount: an answer about what the mark
 * can do must not depend on the rows.
 *
 * The laws the frame enforces (`README.md`): a throw in any hook replaces that
 * layer alone with a sentence; warnings go through `context.report`; `describe`
 * is a sentence, the accessible name of its mount; `facts.channels` names only
 * channels the layer binds.
 */
export interface LayerAdapter<Spec = unknown> {
  /** The definition's `chartKind` this adapter draws. */
  readonly kind: string;
  check(spec: LayeredLayerSpec): LayerCheck<Spec>;
  /** Asked with the layer's rows and bindings (none when the frame states its capabilities at mount). */
  facts(spec: Spec, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>): LayerFacts;
  /** The layer in words, for a reader who cannot see it (law 3): the accessible name of its mount. An empty one is refused. Handed the layer's bindings, so it can name what it draws by (a bar's groups). */
  describe(spec: Spec, rows: readonly RenderRow[], encodings?: Readonly<Record<string, string>>): string;
  mount(g: SVGGElement, draw: MarkDraw, spec: Spec, context: LayerContext): LayerMount;
  /** The names and swatches the frame shows beside the plot for this layer, or none. Absent = this kind has no key. */
  seriesKey?(spec: Spec, draw: LayerKeyDraw): FrameSeriesKey | undefined;
}
