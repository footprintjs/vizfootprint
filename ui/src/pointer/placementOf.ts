/**
 * FROM A RECORDED ACT TO A PLACEMENT — pure, no DOM. An act in the session's
 * own vocabulary (a `filter` range, a `select` pick, a clear, a step back or
 * forward) becomes the placement the pointer shows it at, so a host can show
 * any recorded step, whoever made it. An act it cannot place is answered "no
 * placement" with a reason and a sentence, never with a guess.
 *
 * A RECORDED PLACE IS TRUE ONLY ON THE VIEW IT WAS MADE ON. Every placement
 * that names a channel or a category carries the FIELD the act was on: the
 * channel is chosen by the field the view shows NOW (`ViewOnScreen.shows`),
 * and the chart is asked with that field, so a chart that has since moved it
 * answers `other-field` instead of finding the same numbers elsewhere.
 *
 * It lives in the pointer's entry because it makes the pointer's `Placement`
 * and names the UI's locate port; the record library below must not know the
 * UI. It reads the session's act type only as a type.
 */
import type { DispatchAction } from 'vizfootprint/session';
import { quote } from 'vizfootprint/def';
import type { LocateChannel, LocatePort, LocateQuestion } from '../contract/locate.js';
import { slotName } from '../primitives/slotValues.js';
import type { Placement } from './types.js';
import { withArticle } from './words.js';

/** A step through the record, made with the time-travel bar's buttons. */
export interface StepAct {
  readonly step: 'back' | 'forward';
}

/** What a host may hand in: an act as the session records it, or a step. */
export type RecordedAct = DispatchAction | StepAct;

/** A view as it is on screen now. */
export interface ViewOnScreen {
  /** The port its chart answers on. */
  readonly locate: LocatePort;
  /** The selector of the element its chart is drawn in. */
  readonly element: string;
  /** The field each position channel shows now (a bar's band is its `x`). */
  readonly shows: Readonly<Partial<Record<LocateChannel, string>>>;
  /** The channels drawn as a band of categories (a bar's `x`). A value picked there is asked as the category the band draws it under (`slotName`), whatever its type. */
  readonly bands?: readonly LocateChannel[];
  /** The field whose values are its rows' ids, the ids the hover port speaks (a table's id field). */
  readonly rowField?: string;
}

/** The host's lookup from a view id to the view on screen; `undefined` = no such view is drawn. */
export type ViewLookup = (viewId: string) => ViewOnScreen | undefined;

/**
 * Why an act has no placement:
 * - `unknown-view` — the lookup knows no such view on screen.
 * - `field-not-shown` — the view shows the act's field on no channel now (and it is not its row field).
 * - `open-range` — the range is open at one end: there is no second edge to drag to.
 * - `many-values` — the pick names several values, or all but some: there is no one place to press.
 * - `not-a-value` — the picked value is not a number or a text, so no chart places it (on a band every value is asked by the band's own slot rule, so a band never answers this).
 * - `no-place-known` — the library knows no place on screen where this kind of act is made.
 */
export type NoPlacementReason = 'unknown-view' | 'field-not-shown' | 'open-range' | 'many-values' | 'not-a-value' | 'no-place-known';

/** Every reason, in the order the type lists them. */
export const NO_PLACEMENT_REASONS: readonly NoPlacementReason[] = ['unknown-view', 'field-not-shown', 'open-range', 'many-values', 'not-a-value', 'no-place-known'];

export type PlacementAnswer =
  | { readonly placed: true; readonly placement: Placement }
  | { readonly placed: false; readonly reason: NoPlacementReason; readonly words: string };

/** A CSS string, quoted and escaped, for an attribute selector: a quote, a backslash and a control character cannot end it early. */
export function cssString(value: string): string {
  // a control character is written as its code point (CSS Syntax, "consume an escaped code point"); NUL as U+FFFD, which it becomes anyway
  const escaped = value.replace(/[\\"]/g, '\\$&').replace(/[\u0000-\u001f\u007f]/g, (c) => `\\${c === '\u0000' ? 'fffd' : c.charCodeAt(0).toString(16)} `);
  return `"${escaped}"`;
}

const placed = (placement: Placement): PlacementAnswer => ({ placed: true, placement });
const none = (reason: NoPlacementReason, because: string): PlacementAnswer => ({ placed: false, reason, words: `No placement: ${because}.` });
const press = (selector: string): PlacementAnswer => placed({ target: { on: 'element', selector }, gesture: 'press' });
const onChart = (view: ViewOnScreen, question: LocateQuestion, gesture: Placement['gesture']): PlacementAnswer => placed({ target: { on: 'chart', locate: view.locate, question, element: view.element }, gesture });

/** A clear is made with the remove button on the view's selection chip. */
const clearOf = (viewId: string): PlacementAnswer => press(`[data-vzf="selection-chips"] [data-view=${cssString(viewId)}] [data-vzf="selection-clear"]`);

/** The channel that shows this field now, if one does. */
const channelOf = (view: ViewOnScreen, field: string): LocateChannel | undefined => (['x', 'y'] as const).find((channel) => view.shows[channel] === field);

const notShown = (viewId: string, field: string): PlacementAnswer => none('field-not-shown', `view ${quote(viewId)} shows ${quote(field)} on no channel now, so the act has no true place there`);
const unknownView = (viewId: string): PlacementAnswer => none('unknown-view', `no view ${quote(viewId)} is on screen`);

/** One picked value on one field: a row by its id, a value of any kind on a band by the category it is drawn under, a text by its category, a number at its place on the channel. */
function pick(viewId: string, field: string, value: unknown, views: ViewLookup): PlacementAnswer {
  const view = views(viewId);
  if (view === undefined) return unknownView(viewId);
  const placeable = typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
  if (view.rowField === field) return placeable ? onChart(view, { kind: 'mark', mark: { by: 'row', id: String(value) } }, 'press') : notAValue(field);
  const channel = channelOf(view, field);
  if (channel === undefined) return notShown(viewId, field);
  // on a band the value is asked as the band names it, whatever its kind (2 under "2", true under "true", a null cell
  // under "null"): the band's own rule decides, not this file's idea of a value
  if (view.bands?.includes(channel) === true) return onChart(view, { kind: 'mark', mark: { by: 'category', category: slotName(value), field } }, 'press');
  if (typeof value === 'string') return onChart(view, { kind: 'mark', mark: { by: 'category', category: value, field } }, 'press');
  if (typeof value === 'number' && Number.isFinite(value)) return onChart(view, { kind: 'value', channel, value, field }, 'press');
  return notAValue(field);
}

const notAValue = (field: string): PlacementAnswer => none('not-a-value', `the value picked on ${quote(field)} is not a number or a text, so no chart places it`);
const noPlaceKnown = (what: string): PlacementAnswer => none('no-place-known', `the library knows no place on screen where ${what} is made`);

type SelectAct = Extract<DispatchAction, { readonly verb: 'select' }>;

function select(act: SelectAct, views: ViewLookup): PlacementAnswer {
  if ('fields' in act) return act.values === null ? clearOf(act.viewId) : noPlaceKnown('a cell selection');
  if ('seed' in act) return act.seed === null ? clearOf(act.viewId) : noPlaceKnown('a walk from a node');
  if ('values' in act) {
    if (act.values === null) return clearOf(act.viewId);
    if (act.exclude === true || act.values.length !== 1) return none('many-values', `the pick names ${act.exclude === true ? 'all values but some' : `${act.values.length} values`}, so it has no one place to press`);
    return pick(act.viewId, act.field, act.values[0], views);
  }
  return act.value === null ? clearOf(act.viewId) : pick(act.viewId, act.field, act.value, views);
}

/**
 * A range end's value: the value itself for a kept end, the value inside `{ exclusive: v }` for an end that leaves
 * it out. The pointer reads only the session's types (rule 5 of `../layers.test.ts`), and a recorded end passed the
 * library's door, so a marker here is a well-formed one; an end that leaves its value out still stands at it.
 */
function endValue(end: number | string | { readonly exclusive: number | string }): number | string {
  return typeof end === 'object' ? end.exclusive : end;
}

/** Where a recorded act is shown, or why it cannot be. */
export function placementOf(act: RecordedAct, views: ViewLookup): PlacementAnswer {
  if ('step' in act) return press(`[data-step="${act.step}"]`);
  switch (act.verb) {
    case 'filter': {
      if (act.range === null) return clearOf(act.viewId);
      const view = views(act.viewId);
      if (view === undefined) return unknownView(act.viewId);
      const channel = channelOf(view, act.field);
      if (channel === undefined) return notShown(act.viewId, act.field);
      const [from, to] = act.range;
      if (from === null || to === null) return none('open-range', `the range on ${quote(act.field)} is open at one end, so it has no second edge to drag to`);
      // the drag runs between the two values: the pointer only shows, and the act the host lands is the recorded one, its marker included
      return onChart(view, { kind: 'range', channel, from: endValue(from), to: endValue(to), field: act.field }, 'drag');
    }
    case 'select':
      return select(act, views);
    case 'bookmark':
      return press('[data-vzf="bookmark-open"]');
    default:
      return noPlaceKnown(`${withArticle(act.verb)} act`);
  }
}
