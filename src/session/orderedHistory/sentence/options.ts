/**
 * WHAT A HOST MAY ADD TO THE WORDS — one options shape, taken by every
 * function of this folder that says a commit or an act.
 *
 * - `labels`: the name a person knows a view by, per view id. The words name
 *   the chart an act was made on by it ("category = Formal on "Price by
 *   region""), quoted, escaped and cut by the one owner of caller text
 *   (`../../../prose/quoted.ts`). A view with no label is said as before.
 * - `listed`: how many values a list in a sentence names before it says how
 *   many more there are (`../../../prose/listed.ts`, default
 *   {@link LISTED_ITEMS}).
 *
 * The options are read as JSON from anywhere: anything that is not one of
 * these reads as absent, so a call with arbitrary options never throws.
 */
import { ENCODING_VIEW_PREFIX, PROSE_VIEW_PREFIX } from '../../../branches/fold.js';
import { verbOf } from '../../../branches/features.js';
import { LISTED_ITEMS } from '../../../prose/listed.js';
import { quoted } from '../../../prose/quoted.js';

export interface WordsOptions {
  /**
   * The label of each view the host has one for, by view id: a chart's
   * declared label, or any name the host shows for it. An empty label is no
   * label.
   */
  readonly labels?: { readonly [viewId: string]: string };
  /**
   * How many values a list names before it says "and N more": a whole number
   * of at least 1, or `Infinity` for every value. Default {@link LISTED_ITEMS} (5).
   */
  readonly listed?: number;
}

/** The options as the words use them. */
export interface ReadOptions {
  /** The words that name the chart a commit with this view id was made on (` on "Price by region"`), or `''`. */
  readonly onChart: (viewId: string) => string;
  /** The host's label of this view, quoted, or `undefined`. */
  readonly labelOf: (viewId: string) => string | undefined;
  readonly listed: number;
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
  const k = given.listed;
  const listed = typeof k === 'number' && (k === Infinity || (Number.isInteger(k) && k >= 1)) ? k : LISTED_ITEMS;
  const labelOf = (viewId: string): string | undefined => {
    const label = Object.hasOwn(labels, viewId) ? labels[viewId] : undefined;
    return typeof label === 'string' && label !== '' ? quoted(label) : undefined;
  };
  const onChart = (viewId: string): string => {
    const chart = chartOf(viewId);
    const label = chart === undefined ? undefined : labelOf(chart);
    return label === undefined ? '' : ` on ${label}`;
  };
  return { onChart, labelOf, listed };
}
