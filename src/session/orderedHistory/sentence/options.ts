/**
 * WHAT A HOST MAY ADD TO THE WORDS — one options shape, taken by every
 * function of this folder that says a commit or an act.
 *
 * - `labels`: the name a person knows a view by, per view id. The words name
 *   the chart an act was made on by it ("category = Formal on "Price by
 *   region""), cut by the one bound and passed through the caller's text
 *   strategy once (`./text.ts`). A layer address (`net~edges`) takes its
 *   own label, else its view's. A view with no label is said as before.
 * - `listed`: how many values a list in a sentence names before it says how
 *   many more there are (`../../../prose/listed.ts`, default 5).
 * - `analyses`: the kinds of calculation that the page brings, so the words say
 *   what a record of one of them landed.
 *
 * The options are read as JSON from anywhere: anything that is not one of
 * these reads as absent, so a call with arbitrary options never throws.
 */
import { ENCODING_VIEW_PREFIX, PROSE_VIEW_PREFIX } from '../../../branches/fold.js';
import { verbOf } from '../../../branches/features.js';
import { type BringsAnalyses, type CalculationKind, kindsFrom, type Kinds } from '../../../def/builtinAnalyses.js';
import { splitLayerAddress } from '../../../def/layerAddress.js';
import { readMeaningLookup, type MeaningLookup } from './declared.js';

export interface WordsOptions extends BringsAnalyses {
  /**
   * The label of each view the host has one for, by view id: a chart's
   * declared label, or any name the host shows for it. An empty label is no
   * label.
   */
  readonly labels?: { readonly [viewId: string]: string };
  /**
   * How many values a list names before it says "and N more": a whole number
   * of at least 1, or `Infinity` for every value; anything else is the default, 5.
   */
  readonly listed?: number;
  /**
   * The app's meaning table (`readMeanings`, `vizfootprint/meaning`), or any
   * lookup with its `of`: a selection act's words are followed by the app's
   * meaning of it, as its own sentence (`./declared.ts`).
   */
  readonly meanings?: MeaningLookup;
}

/** The options as the words use them. */
export interface ReadOptions {
  /** The kinds of calculation a record may name; a list that no door would take reads as absent. */
  readonly kinds: Kinds;
  /** The host's label of this view (or, for a layer address, of the view it belongs to), as given; `undefined` when it has none. */
  readonly labelOf: (viewId: string) => string | undefined;
  /** The host's label of the chart a commit with this view id was made on, as given; `undefined` when it has none. */
  readonly chartLabelOf: (viewId: string) => string | undefined;
  /** How many values a list names, as given; `listed` (`../../../prose/listed.ts`) judges it. */
  readonly listed: unknown;
  /** The app's words for a kind of act on a view address, as given; `undefined` when it declared none or there is no lookup. */
  readonly meaningOf: (viewId: string, kind: string) => string | undefined;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The chart a commit with this view id was made on: a selection's view is the
 * chart; a change of binding (`encoding:`) or of words (`prose:`) names the
 * chart it changed. Every other namespace (an analysis, a note, a link, the
 * layout, a proposed chart's registration) was made on no chart.
 */
function chartOf(viewId: string): string | undefined {
  if (viewId === '') return undefined;
  switch (verbOf({ viewId, kind: 'point' })) {
    case 'select': return viewId;
    case 'reencode': return viewId.slice(ENCODING_VIEW_PREFIX.length);
    case 'describe': return viewId.slice(PROSE_VIEW_PREFIX.length);
    default: return undefined;
  }
}

/** Reads options given as any JSON. */
export function readOptions(options: unknown): ReadOptions {
  const given = isRecord(options) ? options : {};
  const labels = isRecord(given.labels) ? given.labels : {};
  const own = (id: string): string | undefined => {
    const label = Object.hasOwn(labels, id) ? labels[id] : undefined;
    return typeof label === 'string' && label !== '' ? label : undefined;
  };
  // a layer address (`net~edges`) is looked up whole first, then as the view it belongs to (the one owner of its grammar)
  const labelOf = (viewId: string): string | undefined => {
    const parts = splitLayerAddress(viewId);
    return own(viewId) ?? (parts.layerId === undefined ? undefined : own(parts.viewId));
  };
  const chartLabelOf = (viewId: string): string | undefined => {
    const chart = chartOf(viewId);
    return chart === undefined ? undefined : labelOf(chart);
  };
  const kinds = kindsFrom(given.analyses as readonly CalculationKind[] | undefined, []);
  return { kinds, labelOf, chartLabelOf, listed: given.listed, meaningOf: readMeaningLookup(given.meanings) };
}
