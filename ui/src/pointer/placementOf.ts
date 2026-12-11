/**
 * FROM A RECORDED ACT TO A PLACEMENT — pure, no DOM. An act in the session's
 * own vocabulary (a `filter` range, a `select` pick, a clear, a step back or
 * forward, a view's window) becomes the placement the pointer shows it at, so a host can show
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
import type { DispatchAction, ViewWindow, WindowAsk } from 'vizfootprint/session';
import { DASHBOARD_LAYOUT, quote, rowIdText } from 'vizfootprint/def';
import type { LocateChannel, LocatePort, LocateQuestion, LocateValue } from '../contract/locate.js';
import { windowRefusal, type WindowAxisKind } from '../charts/window/windowSpan.js';
import { slotName } from '../primitives/slotValues.js';
import { madeOnPanel, type ConditionPanelLookup } from './conditionPlace.js';
import type { Placement } from './types.js';
import { lookWords, withArticle } from './words.js';
import { changePlace, sortPlace } from './actPlaces/controls.js';
import { looksAtPlace } from './columnLook.js';

/** A step through the record, made with the time-travel bar's buttons. */
export interface StepAct {
  readonly step: 'back' | 'forward';
}

/** A move of the cursor to one named commit, made with that commit's chip on the commit rail. */
export interface SeekAct {
  readonly seek: string;
}

/** A pointer at one mark, which selects nothing (an agent's hover): placed where a press for a select on it would be, and pointed at. */
export interface LookAct {
  readonly look: { readonly viewId: string; readonly field: string; readonly value: unknown };
}

/**
 * A pointer at a whole view, or at one whole column of it (`field`), which selects nothing (an agent's hover with no
 * value, `VizPrepared.looksAt`): pointed at where the view names the column (its axis title, its legend, its header),
 * or at the view's own element (`./columnLook.ts`).
 */
export interface LooksAtAct {
  readonly looksAt: { readonly viewId: string; readonly field?: string };
}

/** What a host may hand in: an act as the session records it, a step, a move to a commit, a look at a mark, or a look at a whole view or column. */
export type RecordedAct = DispatchAction | StepAct | SeekAct | LookAct | LooksAtAct;

/** How a channel's axis places its values: what the chart's own rule reads to say whether it draws a window there. */
export interface ZoomAxis {
  /** Numbers, or dates placed by their epoch (a line over dates). */
  readonly kind: WindowAxisKind;
  /** The curve the axis is drawn on. Absent = linear. */
  readonly transform?: 'linear' | 'log';
}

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
  /** The field whose values are its rows' ids, the ids the hover port speaks (a table's id field, a network's node key). */
  readonly rowField?: string;
  /** The field whose values name its marks though no channel shows it (a map's `regionField`). A value picked there is asked as the category the chart draws it under. */
  readonly categoryField?: string;
  /** The field it shows as colour, with a legend entry a press on which picks one of its values (a scatter's `color` with `selectGroups`). A value picked there is pressed on its entry, asked as the category the legend names it by. */
  readonly colorField?: string;
  /**
   * The position channels its chart can draw a window on (its renderer's `canPanZoom`: a scatter's x and y, a
   * line's x), each with how its axis places values now. A window asked on any other channel has no place
   * there, and neither has one the axis refuses to draw (bounds that are not its kind or do not run low to
   * high, a low end at or below zero on a logarithmic axis): the chart's own rule is asked
   * (`../charts/window/windowSpan.ts`), so no drag is offered where the chart would show its whole range.
   * Absent = it draws none.
   */
  readonly zooms?: Readonly<Partial<Record<LocateChannel, ZoomAxis>>>;
  /**
   * The window it shows now, as the session serves it (`views[].window`). While its chart draws one it draws
   * a reset control too (`[data-vzf="window-reset"]`), which is where a reset is pressed. Absent = the whole range.
   */
  readonly window?: ViewWindow;
  /** The fields it draws as column headers, a table's columns: where a look at a whole column is pointed at (`[data-vzf="column-header"]`). Absent = none. */
  readonly headers?: readonly string[];
  /** Channels with an actionable field picker in this mounted view or layer. */
  readonly fieldControls?: readonly string[];
  /** Columns with a live sort control, excluding read-only or refused columns. */
  readonly sortableHeaders?: readonly string[];
}

/** The host's lookup from a view id to the view on screen; `undefined` = no such view is drawn. */
export type ViewLookup = (viewId: string) => ViewOnScreen | undefined;

/**
 * Why an act has no placement:
 * - `unknown-view` — the lookup knows no such view on screen.
 * - `field-not-shown` — the view shows the act's field on no channel now (and it is not its row field).
 * - `open-range` — the range is open at one end: there is no second edge to drag to (and no condition panel the host named for the view makes it, `ConditionPanelLookup`).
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

/**
 * A clear of several selections is made with the chips' clear-all button, which
 * lands the same act: one clear naming each view the chips show (`sessionView ·
 * clearAll`). A list of one view is that chip's remove button, the ordinary
 * clear the session lands for it.
 */
const clearAllOf = (clear: 'all' | readonly string[]): PlacementAnswer =>
  clear !== 'all' && clear.length === 1 ? clearOf(clear[0]!) : press('[data-vzf="selection-chips"] [data-vzf="selection-clear-all"]');

/** The channel that shows this field now, if one does. */
const channelOf = (view: ViewOnScreen, field: string): LocateChannel | undefined => (['x', 'y'] as const).find((channel) => view.shows[channel] === field);

const notShown = (viewId: string, field: string): PlacementAnswer => none('field-not-shown', `view ${quote(viewId)} shows ${quote(field)} on no channel now, so the act has no true place there`);
const unknownView = (viewId: string): PlacementAnswer => none('unknown-view', `no view ${quote(viewId)} is on screen`);

/** One picked value on one field: a row by its id, a value of any kind on a band by the category it is drawn under, a text by its category, a number at its place on the channel. */
function pick(viewId: string, field: string, value: unknown, views: ViewLookup): PlacementAnswer {
  const view = views(viewId);
  if (view === undefined) return unknownView(viewId);
  // a row is asked by the one reading of a row id (`rowIdText`), the name its chart's marks and the hover carry
  if (view.rowField === field) {
    const id = rowIdText(value);
    return id !== undefined ? onChart(view, { kind: 'mark', mark: { by: 'row', id } }, 'press') : namesNoRow(field, value);
  }
  if (view.categoryField === field || view.colorField === field) return onChart(view, { kind: 'mark', mark: { by: 'category', category: slotName(value), field } }, 'press');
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
/** A value picked on a view's row field that names no row: a number past 2^53 - 1 from zero says why; anything else is no number or text. */
const namesNoRow = (field: string, value: unknown): PlacementAnswer =>
  typeof value === 'number' && Number.isFinite(value)
    ? none('not-a-value', `the value picked on ${quote(field)}, ${String(value)}, is a number past ${String(Number.MAX_SAFE_INTEGER)} from zero, which may be two row ids made one, so it names no row a chart can place`)
    : notAValue(field);
const noPlaceKnown = (what: string): PlacementAnswer => none('no-place-known', `the library knows no place on screen where ${what} is made`);

type SelectAct = Extract<DispatchAction, { readonly verb: 'select' }>;
type CellAct = Extract<SelectAct, { readonly fields: readonly [string, string] }>;

/** One side of a cell as a question names it: one value, or a closed range; or why it has no place. */
type CellPart = { readonly channel: LocateChannel; readonly field: string; readonly part: LocateValue | readonly [LocateValue, LocateValue] };

const openRange = (field: string): PlacementAnswer => none('open-range', `the range on ${quote(field)} is open at one end, so it has no second edge to drag to`);

/** One side of a recorded cell on the view: the channel that shows its field now, and its value or its range there. */
function cellPart(viewId: string, view: ViewOnScreen, field: string, side: unknown): CellPart | PlacementAnswer {
  const channel = channelOf(view, field);
  if (channel === undefined) return notShown(viewId, field);
  if (Array.isArray(side)) {
    const [from, to] = side as unknown as readonly [RangeEnd | null, RangeEnd | null];
    return from === null || to === null ? openRange(field) : { channel, field, part: [endValue(from), endValue(to)] };
  }
  // on a band the value is asked as the band names it; elsewhere a text or a finite number is placed as it is
  if (view.bands?.includes(channel) === true) return { channel, field, part: slotName(side) };
  if (typeof side === 'string' || (typeof side === 'number' && Number.isFinite(side))) return { channel, field, part: side };
  return notAValue(field);
}

/**
 * A cell is one act on two fields, each shown on its own channel. Two closed ranges are the box a drag draws
 * across both (a scatter's box brush); a cell that holds a value on either side is the drawn cell a press acts
 * on (a heatmap's bucket by its row), asked as a mark so the chart can say it holds no such cell. Each side
 * carries its field, so a chart that has since moved one answers `other-field`.
 */
function cellOf(act: CellAct, values: readonly [unknown, unknown], views: ViewLookup): PlacementAnswer {
  const view = views(act.viewId);
  if (view === undefined) return unknownView(act.viewId);
  const sides: CellPart[] = [];
  for (const [i, field] of act.fields.entries()) {
    const side = cellPart(act.viewId, view, field, values[i]);
    if ('placed' in side) return side;
    sides.push(side);
  }
  const x = sides.find((s) => s.channel === 'x');
  const y = sides.find((s) => s.channel === 'y');
  if (x === undefined || y === undefined) return noPlaceKnown(`a cell on ${quote(act.fields[0])} twice`);
  if (Array.isArray(x.part) && Array.isArray(y.part)) {
    return onChart(view, { kind: 'box', x: x.part as readonly [LocateValue, LocateValue], y: y.part as readonly [LocateValue, LocateValue], xField: x.field, yField: y.field }, 'drag');
  }
  return onChart(view, { kind: 'mark', mark: { by: 'cell', x: x.part, y: y.part, xField: x.field, yField: y.field } }, 'press');
}

function select(act: SelectAct, views: ViewLookup): PlacementAnswer {
  if ('clear' in act) return clearAllOf(act.clear);
  if ('fields' in act) return act.values === null ? clearOf(act.viewId) : cellOf(act, act.values, views);
  if ('seed' in act) return act.seed === null ? clearOf(act.viewId) : noPlaceKnown('a walk from a node');
  if ('values' in act) {
    if (act.values === null) return clearOf(act.viewId);
    if (act.exclude !== true && act.values.length > 1) {
      const view = views(act.viewId);
      if (view?.rowField === act.field) {
        const ids = new Set<string>();
        for (const value of act.values) {
          const id = rowIdText(value);
          if (id === undefined) return namesNoRow(act.field, value);
          ids.add(id);
        }
        const rowIds = [...ids];
        const target = { on: 'chart' as const, locate: view.locate, element: view.element,
          question: { kind: 'mark' as const, mark: { by: 'row' as const, id: rowIds[0]! } } };
        return placed({ target, gesture: 'press', rowIds });
      }
    }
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
function endValue(end: RangeEnd): number | string {
  return typeof end === 'object' ? end.exclusive : end;
}

/** A recorded range end that holds a value: kept as it is, or left out (`{ exclusive: v }`). */
type RangeEnd = number | string | { readonly exclusive: number | string };

const WINDOW_CHANNELS = ['x', 'y'] as const;

/** A bound a chart can place: a finite number, or a date as the record writes it. */
const isBound = (bound: unknown): bound is LocateValue => typeof bound === 'string' || (typeof bound === 'number' && Number.isFinite(bound));

/** One channel of a window as a question names it: the field the view shows there now, and the two bounds. */
interface WindowSide { readonly channel: LocateChannel; readonly field: string; readonly bounds: readonly [LocateValue, LocateValue] }

/**
 * A view's window (`navigate` with `window`) is made on the plot: a drag along the channel between its two
 * bounds, as a filter range gets, or across the box when it names both channels. A reset is a press on the
 * chart's reset control, which is drawn only while the view shows a window and shows the whole range on every
 * channel at once. Each of these has no placement, by a reason this file already had:
 *
 * - a channel the view's chart draws no window on (`ViewOnScreen.zooms`): `no-place-known`;
 * - a channel that shows no column now: `field-not-shown`;
 * - a bound that is not a finite number or a text: `not-a-value`;
 * - bounds the chart's axis refuses to draw (`windowRefusal`, the chart's own rule and its own reason: not the
 *   axis's kind, not low to high, a low end at or below zero on a logarithmic axis): `no-place-known`;
 * - a reset while the view shows no window, or one that leaves a shown window in place: `no-place-known`;
 * - a window on one channel with a reset of a window shown on the other: `no-place-known` (no one gesture does both).
 */
function windowOf(viewId: string, ask: WindowAsk, views: ViewLookup): PlacementAnswer {
  const view = views(viewId);
  if (view === undefined) return unknownView(viewId);
  const sides: WindowSide[] = [];
  const resets: LocateChannel[] = [];
  for (const channel of WINDOW_CHANNELS) {
    const bounds = ask[channel];
    if (bounds === undefined) continue;
    if (bounds === null) {
      resets.push(channel);
      continue;
    }
    const axis = view.zooms?.[channel];
    if (axis === undefined) return noPlaceKnown(`a window on ${channel} of view ${quote(viewId)}`);
    const field = view.shows[channel];
    if (field === undefined) return none('field-not-shown', `view ${quote(viewId)} shows no column on ${channel} now, so a window there has no true place`);
    const [lo, hi] = bounds as readonly [unknown, unknown];
    if (!isBound(lo) || !isBound(hi)) return none('not-a-value', `a bound of the ${channel} window is not a number or a text, so no chart places it`);
    // the chart's own rule: a window it refuses is drawn as the whole range, and a drag shown there would be a place the act never has
    const refused = windowRefusal([lo, hi], axis.kind, axis.transform);
    if (refused !== undefined) return none('no-place-known', `view ${quote(viewId)} draws no window on ${channel} between these bounds, because ${refused}; it shows its whole range, so there is no place to drag`);
    sides.push({ channel, field, bounds: [lo, hi] });
  }
  const shown = WINDOW_CHANNELS.filter((channel) => view.window?.[channel] !== undefined);
  const [first, second] = sides;
  if (first === undefined) {
    if (resets.length === 0) return noPlaceKnown('a navigate act');
    if (shown.length === 0) return none('no-place-known', `view ${quote(viewId)} shows no window now, so it draws no reset control to press`);
    const kept = shown.find((channel) => !resets.includes(channel));
    if (kept !== undefined) return none('no-place-known', `the reset control of view ${quote(viewId)} shows the whole range on every channel, and this act leaves the ${kept} window in place`);
    return press(`${view.element} [data-vzf="window-reset"]`);
  }
  const undone = resets.find((channel) => shown.includes(channel));
  if (undone !== undefined) return none('no-place-known', `the act sets a window on ${first.channel} and resets the one on ${undone}, and no one gesture does both`);
  // x comes first in `WINDOW_CHANNELS`, so two sides are x then y
  if (second !== undefined) return onChart(view, { kind: 'box', x: first.bounds, y: second.bounds, xField: first.field, yField: second.field }, 'drag');
  return onChart(view, { kind: 'range', channel: first.channel, from: first.bounds[0], to: first.bounds[1], field: first.field }, 'drag');
}

/** The cockpit's arrangement (`layout:dashboard`): a preset is made with its option, the focused view with its thumbnail. */
function layoutNote(field: string | undefined, value: unknown): PlacementAnswer {
  // a note's value is read as the record holds it: only a text names an option or a view
  if (field === 'preset' && typeof value === 'string') return press(`[data-preset-option=${cssString(value)}]`);
  if (field === 'focus' && typeof value === 'string') return press(`[data-chart=${cssString(value)}] [data-vzf="focus-thumb"]`);
  return noPlaceKnown(`${withArticle(field ?? 'layout')} note of the arrangement`);
}

/** A look is pointed at, never pressed: where a press for a select on the mark would be, with its words. */
function lookAt(look: LookAct['look'], views: ViewLookup): PlacementAnswer {
  const at = pick(look.viewId, look.field, look.value, views);
  return at.placed ? placed({ ...at.placement, gesture: 'point', words: lookWords(look.field, look.value) }) : at;
}

/**
 * A condition on the view's condition panel: highlighted there (`point`), with the condition's words, never pressed.
 * The panel's form shows the column, comparison and value a person last set, not the act's, so a press on its button
 * would picture another act; the highlight says where the act is made and the words say what it is. The place is the
 * panel holding a column option that makes exactly this record (`./conditionPlace.ts`), so a panel that does not
 * offer it is no place on the page. The host's selector is wrapped in `:is()`, so a selector list (`#a, #b`) asks
 * the same of each of its members.
 */
function onPanel(act: DispatchAction, panels: ConditionPanelLookup): PlacementAnswer | undefined {
  const made = madeOnPanel(act);
  const panel = made === undefined ? undefined : panels(made.viewId);
  // an empty selector names no panel (and an empty `:is()` would match nothing, or throw)
  if (made === undefined || panel === undefined || panel.trim() === '') return undefined;
  const offers = made.ways.map((way) => `option[data-field=${cssString(made.field)}][data-type="${way.type}"][data-conditions~="${way.is}"]`).join(', ');
  return placed({ target: { on: 'element', selector: `:is(${panel}):has(${offers})`, name: `the condition panel for ${quote(made.field)}` }, gesture: 'point', words: made.words });
}

/**
 * Where a recorded act is shown, or why it cannot be. Given `panels`, a condition the view's chart has no place for
 * (a range open at one end, several values, a column it does not draw, a view with no chart on screen) is shown on
 * the view's condition panel when that panel makes exactly its record; every other answer is as without it.
 */
export function placementOf(act: RecordedAct, views: ViewLookup, panels?: ConditionPanelLookup): PlacementAnswer {
  const onView = placementOnView(act, views);
  if (onView.placed || panels === undefined || 'step' in act || 'seek' in act || 'look' in act || 'looksAt' in act) return onView;
  return onPanel(act, panels) ?? onView;
}

/** Where a recorded act is shown on its view, or why it cannot be. */
function placementOnView(act: RecordedAct, views: ViewLookup): PlacementAnswer {
  if ('step' in act) return press(`[data-step="${act.step}"]`);
  if ('seek' in act) return press(`[data-commit=${cssString(act.seek)}]`);
  if ('look' in act) return lookAt(act.look, views);
  if ('looksAt' in act) return looksAtPlace(act.looksAt, views, cssString);
  switch (act.verb) {
    case 'filter': {
      if (act.range === null) return clearOf(act.viewId);
      const view = views(act.viewId);
      if (view === undefined) return unknownView(act.viewId);
      const channel = channelOf(view, act.field);
      if (channel === undefined) return notShown(act.viewId, act.field);
      const [from, to] = act.range;
      if (from === null || to === null) return openRange(act.field);
      // the drag runs between the two values: the pointer only shows, and the act the host lands is the recorded one, its marker included
      return onChart(view, { kind: 'range', channel, from: endValue(from), to: endValue(to), field: act.field }, 'drag');
    }
    case 'select':
      return select(act, views);
    case 'bookmark':
      return press('[data-vzf="bookmark-open"]');
    case 'reencode': {
      const view = views(act.viewId);
      if (view === undefined) return unknownView(act.viewId);
      const place = changePlace(act, view, cssString);
      return place === undefined ? noPlaceKnown('a reencode act') : placed(place);
    }
    case 'navigate':
      if (act.sort !== undefined) {
        const view = views(act.viewId);
        if (view === undefined) return unknownView(act.viewId);
        const place = sortPlace(act.sort, view, cssString);
        return place === undefined ? noPlaceKnown('this sort') : placed(place);
      }
      if (act.viewId === DASHBOARD_LAYOUT) return layoutNote(act.field, act.value);
      return act.window === undefined ? noPlaceKnown(`${withArticle(act.verb)} act`) : windowOf(act.viewId, act.window, views);
    default:
      return noPlaceKnown(`${withArticle(act.verb)} act`);
  }
}
