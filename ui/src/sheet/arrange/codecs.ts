import type { SortSpec } from 'vizfootprint/data';
import {
  SHEET_SORT_PROP,
  SHEET_HIDDEN_PROP,
  SHEET_ORDER_PROP,
  SHEET_FROZEN_PROP,
  type SheetLayoutFold,
  type SheetArrangementValues,
  type SheetArrangementProp,
  sheetLayoutScope,
} from './schema.js';

/**
 * NO ARRANGEMENT, as the commit carries it: the EMPTY string. A layout note's
 * value must be a plain string, so "sorted by nothing" and "nothing hidden"
 * are WRITTEN DOWN rather than left off the trace — which is what makes
 * clearing an act a reader can account for.
 */
const CLEARED = '';

/**
 * THE ONE READER all four props share — total, and defensive in the way
 * `parseLayout` is: a blank value, a leaf that is not text at all (`layouts`
 * reaches these readers straight off a poll's JSON, where a leaf can be
 * `null` and `.length` would throw), text that is not JSON, or a shape this
 * version does not know all read as NO arrangement. A stale or foreign wire
 * renders the table's own columns in the table's own order, which is honest,
 * rather than an arrangement nobody asked for.
 */
function fromJsonValue<T>(value: string | undefined, holds: (parsed: unknown) => parsed is T): T | undefined {
  if (typeof value !== 'string' || value.length === 0) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return undefined; // WHY: an unreadable arrangement is no arrangement — never a guessed one
  }
  return holds(parsed) ? parsed : undefined;
}

/** The whole vocabulary of a sort key — a wire carrying anything else is a shape this version does not know. */
const SORT_KEY_SLOTS: readonly string[] = ['field', 'dir', 'absent'];

/** Is this a sort key the window port would accept? A foreign or half-written one is not. */
function holdsSortKey(value: unknown): value is SortSpec {
  if (value === null || typeof value !== 'object') return false;
  const key = value as { field?: unknown; dir?: unknown; absent?: unknown };
  if (typeof key.field !== 'string' || key.field.length === 0) return false;
  if (key.dir !== 'asc' && key.dir !== 'desc') return false;
  if (!(key.absent === undefined || key.absent === 'first' || key.absent === 'last')) return false;
  // WHY an unknown KEY is refused, not ignored: the window port drops a prop it
  // does not know, so a newer wire's "cases ascending, some third rule" would
  // render as "cases ascending" — an order nobody asked for, which is the one
  // thing this codec exists to prevent. The table's own order is the honest read.
  return Object.keys(key).every((k) => SORT_KEY_SLOTS.includes(k));
}

/** A whole sort spec: at least one key, every one of them a key this version knows. */
function holdsSortSpec(value: unknown): value is readonly SortSpec[] {
  return Array.isArray(value) && value.length > 0 && value.every(holdsSortKey);
}

/**
 * A LIST OF COLUMN NAMES, as `hidden` and `order` both carry one: at least one
 * name, every name real text, and no name twice.
 *
 * WHY a duplicate is refused rather than deduped: it is the sort's law over
 * again — one bad member makes the whole arrangement one nobody asked for, and
 * a codec that quietly repaired a wire would hide the drift that produced it.
 */
function holdsNameList(value: unknown): value is readonly string[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  if (!value.every((name) => typeof name === 'string' && name.length > 0)) return false;
  return new Set(value as string[]).size === value.length;
}

/**
 * HOW MANY COLUMNS STAY PUT, as the wire carries it: a whole number, at least
 * one. There is no zero — the key column is the row's identity and is always
 * frozen first (R3) — so `1` and "no arrangement" are the SAME arrangement,
 * and `frozenToLayoutValue` writes the cleared string for both.
 */
function holdsFrozen(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/**
 * THE COUNT AN ARRANGEMENT MEANS, whatever it carries: at least one, whole.
 * ONE owner, spent by the writer, the words and the grid alike — so the value
 * on the trace, the sentence on the rail and the columns that actually stay
 * put can never be three different numbers.
 */
export function frozenCount(frozen: number | undefined): number {
  return frozen === undefined || !Number.isFinite(frozen) ? 1 : Math.max(1, Math.floor(frozen));
}

/** The sort as the commit carries it. No sort is the cleared string, which is how a sort is CLEARED. */
export function sortToLayoutValue(sort: readonly SortSpec[] | undefined): string {
  return sort === undefined || sort.length === 0 ? CLEARED : JSON.stringify(sort);
}

/** The sort back out of the commit — total: see `fromJsonValue`. */
export function sortFromLayoutValue(value: string | undefined): readonly SortSpec[] | undefined {
  return fromJsonValue(value, holdsSortSpec);
}

/** The hidden columns as the commit carries them. Nothing hidden is the cleared string. */
export function hiddenToLayoutValue(hidden: readonly string[] | undefined): string {
  return hidden === undefined || hidden.length === 0 ? CLEARED : JSON.stringify(hidden);
}

/** The hidden columns back out of the commit — total. */
export function hiddenFromLayoutValue(value: string | undefined): readonly string[] | undefined {
  return fromJsonValue(value, holdsNameList);
}

/** The leading column order as the commit carries it. No order is the cleared string. */
export function orderToLayoutValue(order: readonly string[] | undefined): string {
  return order === undefined || order.length === 0 ? CLEARED : JSON.stringify(order);
}

/** The leading column order back out of the commit — total. */
export function orderFromLayoutValue(value: string | undefined): readonly string[] | undefined {
  return fromJsonValue(value, holdsNameList);
}

/** The frozen count as the commit carries it. One column — the key alone, this grid's own law — is the cleared string. */
export function frozenToLayoutValue(frozen: number | undefined): string {
  const count = frozenCount(frozen);
  return count <= 1 ? CLEARED : JSON.stringify(count);
}

/** The frozen count back out of the commit — total. */
export function frozenFromLayoutValue(value: string | undefined): number | undefined {
  return fromJsonValue(value, holdsFrozen);
}

/**
 * THE FOUR CODECS IN ONE TABLE, keyed by the prop each one rides.
 *
 * WHY a record and not a switch: the mapped type makes it TOTAL, so a fifth
 * prop added to `SheetArrangementValues` is a compile error here rather than a
 * prop that silently reads as nothing. The act door and the readers both spend
 * this, which is what keeps one prop's grammar in one place.
 */
const CODECS: { readonly [P in SheetArrangementProp]: { readonly write: (value: SheetArrangementValues[P]) => string; readonly read: (raw: string | undefined) => SheetArrangementValues[P] } } = {
  sort: { write: sortToLayoutValue, read: sortFromLayoutValue },
  hidden: { write: hiddenToLayoutValue, read: hiddenFromLayoutValue },
  order: { write: orderToLayoutValue, read: orderFromLayoutValue },
  frozen: { write: frozenToLayoutValue, read: frozenFromLayoutValue },
};

/** One prop's value, as the commit will carry it. The act door's only writer. */
export function arrangementToLayoutValue<P extends SheetArrangementProp>(prop: P, value: SheetArrangementValues[P]): string {
  // WHY the cast: `CODECS[prop]` is the union of the four entries until `prop` is a
  // single literal, and the mapped type above has already pinned each pair together
  return (CODECS[prop].write as (value: SheetArrangementValues[P]) => string)(value);
}

/**
 * ONE PROP AT THE CURSOR — the arrangement this sheet is in, read off the
 * session's layout fold (`SessionViewState.layouts`). A session standing
 * before any act landed — or one whose source is older than this door — has
 * none, which reads as the table's own columns in the table's own order.
 */
export function sheetArrangementOf<P extends SheetArrangementProp>(layouts: SheetLayoutFold | undefined, viewId: string, prop: P): SheetArrangementValues[P] {
  return (CODECS[prop].read as (raw: string | undefined) => SheetArrangementValues[P])(layouts?.[sheetLayoutScope(viewId)]?.[prop]);
}

/** THE READER a host wires the sheet's `sort` prop from. */
export function sheetSortOf(layouts: SheetLayoutFold | undefined, viewId: string): readonly SortSpec[] | undefined {
  return sheetArrangementOf(layouts, viewId, SHEET_SORT_PROP);
}

/** THE READER a host wires the sheet's `hidden` prop from. */
export function sheetHiddenOf(layouts: SheetLayoutFold | undefined, viewId: string): readonly string[] | undefined {
  return sheetArrangementOf(layouts, viewId, SHEET_HIDDEN_PROP);
}

/** THE READER a host wires the sheet's `order` prop from. */
export function sheetOrderOf(layouts: SheetLayoutFold | undefined, viewId: string): readonly string[] | undefined {
  return sheetArrangementOf(layouts, viewId, SHEET_ORDER_PROP);
}

/** THE READER a host wires the sheet's `frozen` prop from. */
export function sheetFrozenOf(layouts: SheetLayoutFold | undefined, viewId: string): number | undefined {
  return sheetArrangementOf(layouts, viewId, SHEET_FROZEN_PROP);
}
