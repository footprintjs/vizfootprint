/**
 * WHERE A LOOK AT A WHOLE COLUMN OR A WHOLE VIEW IS SHOWN — pure, no DOM. A
 * person who says "this column" points at where the chart names it: the title
 * of the axis it is drawn on, the colour legend, the table's header; "this
 * chart" points at the chart's frame. A look is pointed at, never pressed.
 *
 * THE LOCATORS. Each built-in chart marks every place that names a column with
 * a stable hook and the column it names, so a host finds it with no app code:
 *
 * | place | hook |
 * |---|---|
 * | an axis title (`AxisLabel`, a layered frame's merged title) | `[data-vzf="axis-title"][data-field="<field>"]` |
 * | a colour legend (`LegendBand`) | `[data-vzf="legend"][data-field="<field>"]` |
 * | a table's or the Sheet's column header | `[data-vzf="column-header"][data-field="<field>"]` |
 * | a map's region field label | `[data-vzf="field-title"][data-field="<field>"]` |
 *
 * Each is asked inside the view's own element, and carries the field, so a
 * chart that no longer names the column there has no element that matches:
 * the pointer says so, never points at another column's title.
 *
 * WHICH PLACE. The view on screen says what it draws where (`ViewOnScreen`):
 * a field on `x` or `y` is its axis title; the colour field its legend; one
 * of its `headers` its header; its category field (a map's regions) its field
 * label. A column it names nowhere has no place there (`field-not-shown`),
 * and the words list the columns it does name. A column whose name holds NUL
 * has none either (`no-place-known`): CSS reads NUL as U+FFFD, so no selector
 * names it. `colorField` names a legend the chart draws: a scatter of one
 * colour group draws none, and the page then answers no place.
 */
import { quote } from 'vizfootprint/def';
import { numberText } from '../primitives/amount.js';
import type { Placement } from './types.js';
import type { LooksAtAct, PlacementAnswer, ViewLookup, ViewOnScreen } from './placementOf.js';
import { columnLookWords, viewLookWords } from './words.js';

/** The four places a chart names a column, by their hook. */
export const COLUMN_PLACES = ['axis-title', 'legend', 'column-header', 'field-title'] as const;
export type ColumnPlace = (typeof COLUMN_PLACES)[number];

/** How a place is named in a sentence. */
const PLACE_WORDS: Readonly<Record<ColumnPlace, string>> = {
  'axis-title': 'axis title',
  legend: 'legend',
  'column-header': 'column header',
  'field-title': 'field label',
};

/** At most this many names are listed in the words of a column the view names nowhere; the rest are counted. */
const LISTED = 6;

/** The library's one rule for a CSS string (`placementOf` · `cssString`), handed in so this file imports no value from that one. */
type Css = (value: string) => string;

/** The places a view on screen names columns at, in the order a look prefers them: an axis, the legend, a header, a field label. */
export function placesOf(view: ViewOnScreen): readonly { readonly place: ColumnPlace; readonly field: string }[] {
  const named: { place: ColumnPlace; field: string }[] = [];
  for (const channel of ['x', 'y'] as const) {
    const field = view.shows[channel];
    if (field !== undefined) named.push({ place: 'axis-title', field });
  }
  if (view.colorField !== undefined) named.push({ place: 'legend', field: view.colorField });
  for (const field of view.headers ?? []) named.push({ place: 'column-header', field });
  if (view.categoryField !== undefined) named.push({ place: 'field-title', field: view.categoryField });
  return named;
}

/** The hook of a place that names a column, inside the view's element. */
export function columnSelector(element: string, place: ColumnPlace, field: string, css: Css): string {
  return `${element} [data-vzf="${place}"][data-field=${css(field)}]`;
}

const pointAt = (selector: string, name: string, words: string): PlacementAnswer => {
  const placement: Placement = { target: { on: 'element', selector, name }, gesture: 'point', words };
  return { placed: true, placement };
};

/**
 * A look at a whole view or one whole column of it: pointed at, never pressed. The column where the view names it,
 * the view at its own element; a view not on screen, or a column it names nowhere, has no place, in words.
 */
export function looksAtPlace(look: LooksAtAct['looksAt'], views: ViewLookup, css: Css): PlacementAnswer {
  const view = views(look.viewId);
  if (view === undefined) return { placed: false, reason: 'unknown-view', words: `No placement: no view ${quote(look.viewId)} is on screen.` };
  if (look.field === undefined) return pointAt(view.element, `the view ${quote(look.viewId)}`, viewLookWords(look.viewId));
  const field = look.field;
  // a NUL is no character a selector can name: CSS reads it as U+FFFD, so the hook would never be found
  if (field.includes('\u0000')) return { placed: false, reason: 'no-place-known', words: `No placement: the column ${quote(field)} holds a NUL character, which no selector on the page can name, so a look at the column has no place.` };
  const places = placesOf(view);
  const at = places.find((p) => p.field === field);
  if (at === undefined) return { placed: false, reason: 'field-not-shown', words: `No placement: ${nameNowhere(look.viewId, field, places.map((p) => p.field))}.` };
  return pointAt(columnSelector(view.element, at.place, field, css), `the ${PLACE_WORDS[at.place]} of ${quote(field)}`, columnLookWords(field));
}

/** Why a column has no place on a view, with the columns it does name (the first few, the rest counted). */
function nameNowhere(viewId: string, field: string, named: readonly string[]): string {
  const distinct = [...new Set(named)];
  const start = `view ${quote(viewId)} names ${quote(field)} on no axis, legend or header now`;
  if (distinct.length === 0) return `${start}, and names no column there, so a look at the column has no place on it`;
  const listed = distinct.slice(0, LISTED).map((f) => quote(f)).join(', ');
  const more = distinct.length > LISTED ? ` and ${numberText(distinct.length - LISTED)} more` : '';
  return `${start} (it names ${listed}${more}), so a look at the column has no place on it`;
}
