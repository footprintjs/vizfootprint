/**
 * THE ONE JUDGE OF A SORT, on both sides of the record (as `./windowAsk.ts` is
 * of a window).
 *
 * WRITE SIDE: what a `navigate` with `sort` may ask, judged before anything
 * moves. The ask is read ONCE into plain data by the library's reader for
 * caller input (`../meaning/readData.ts`: own data properties only, no getter
 * called, a throwing Proxy a sentence), and that copy is what is judged and
 * stored.
 *
 * READ SIDE: a stored sort is judged by the SAME rules before it is served
 * ({@link sortOfView}), because a record can come from a replay or another
 * writer. A stored sort the rules refuse now is never served as `sort`: the
 * view shows its rows in the table's own order and `sortNote` says why. A sort
 * is applied whole or not at all — a sort with one key dropped is another
 * order, which nobody asked for.
 *
 * The rules, in this order:
 *
 * 1. the sort is a list of at most {@link SORT_MAX_KEYS} keys (`[]` is no sort);
 * 2. each key is `{ field, dir, absent? }` and nothing else;
 * 3. the view is a declared view, not drawn in layers (a sort on a layered
 *    view is not in this version), and its declared chart kind orders rows
 *    (`./viewSort.ts` · `ROW_ORDERING_KINDS`; a view with no declared encoding
 *    is taken). Clearing (`[]`) is always allowed, so an older record's sort on
 *    such a view can be put away;
 * 4. `field` is a column of the view's table;
 * 5. `dir` is `'asc'` or `'desc'`; `absent`, when given, is `'first'` or
 *    `'last'` (left out, missing values go last: the record writes it);
 * 6. no column is named twice.
 *
 * What this judge does NOT know: how a host draws a view that declares no
 * encoding. A sort the session accepts on one is the order the view was ASKED
 * to show its rows in.
 */
import type { ColumnType } from '../data/types.js';
import { Problems } from '../meaning/problems.js';
import { readFields, readList } from '../meaning/readData.js';
import { ROW_ORDERING_KINDS, SORT_MAX_KEYS, ordersRows, parseSort, type SortKey, type ViewSort } from './viewSort.js';

/** What the session knows about the view, handed to the judge. */
export interface SortContext {
  readonly viewId: string;
  /** True for a view drawn in layers (a frame): it has no sort in this version. */
  readonly layered?: boolean;
  /** The chart kind the view declares; absent when it declares no encoding. */
  readonly chartKind?: string;
  /** A column's type on the view's table, or `undefined` when the table has no such column. */
  readonly typeOf: (field: string) => ColumnType | undefined;
}

/** A refusal: the sentence, and the name it is about (a column, or `sort`). */
export interface SortRefusal {
  readonly refusal: string;
  readonly target: string;
}

const KEY_PARTS = ['field', 'dir', 'absent'] as const;
const SHAPE = 'a sort is a list of keys, first key first, each { field, dir: "asc" | "desc", absent?: "first" | "last" }; [] shows the rows in the table\'s own order';

/** One key read as plain data, before it is judged. */
interface PlainKey {
  readonly field: unknown;
  readonly dir: unknown;
  readonly absent: unknown;
}

/** Read the caller's ask ONCE, as data: a plain list of plain keys. Answers the plain copy, or the first problem as a refusal. */
export function readSortAsk(ask: unknown): readonly PlainKey[] | SortRefusal {
  const problems = new Problems();
  const items = readList(ask, SORT_MAX_KEYS, { subject: 'the sort', path: 'sort', one: 'key', many: 'keys' }, problems);
  const plain: PlainKey[] = [];
  for (const item of items ?? []) {
    const fields = readFields(item.value, KEY_PARTS, { noun: 'sort key' }, `sort[${String(item.index)}]`, problems);
    // a getter is already a problem (its field holds `UNREAD`), so a copy holding one is never judged
    if (fields !== undefined) plain.push({ field: fields.get('field'), dir: fields.get('dir'), absent: fields.get('absent') });
  }
  const [first] = problems.sentences();
  if (first !== undefined) return { refusal: `${first}; ${SHAPE}`, target: 'sort' };
  return plain;
}

/** Judge an ask: read it once ({@link readSortAsk}), then judge that copy, key by key. */
export function judgeSortAsk(ask: unknown, ctx: SortContext): SortRefusal | { readonly sort: ViewSort } {
  const plain = readSortAsk(ask);
  if ('refusal' in plain) return plain;
  if (ctx.layered === true) return layeredRefusal(ctx.viewId);
  if (plain.length > 0 && !ordersRows(ctx.chartKind)) return kindRefusal(ctx.viewId, ctx.chartKind);
  const sort: SortKey[] = [];
  for (const [index, key] of plain.entries()) {
    const at = `sort[${String(index)}]`;
    if (typeof key.field !== 'string' || key.field.length === 0) return { refusal: `${at}.field names the column to sort by, as a non-empty string; ${SHAPE}`, target: 'sort' };
    if (key.dir !== 'asc' && key.dir !== 'desc') return { refusal: `${at}.dir is "asc" or "desc"; ${SHAPE}`, target: key.field };
    if (key.absent !== undefined && key.absent !== 'first' && key.absent !== 'last') return { refusal: `${at}.absent, when given, is "first" or "last" (where missing values go); ${SHAPE}`, target: key.field };
    const judged = judgeSortKey({ field: key.field, dir: key.dir, absent: key.absent ?? 'last' }, sort, ctx);
    if ('refusal' in judged) return judged;
    sort.push(judged);
  }
  return { sort };
}

/** Rules 4 and 6 for one key of a right shape, against the keys before it. Shared by the door and by {@link sortOfView}. */
function judgeSortKey(key: SortKey, before: readonly SortKey[], ctx: SortContext): SortRefusal | SortKey {
  const type = ctx.typeOf(key.field);
  if (type === undefined) return { refusal: `view "${ctx.viewId}" has no column "${key.field}" to sort by`, target: key.field };
  if (before.some((other) => other.field === key.field)) return { refusal: `the sort names "${key.field}" twice; each column is one key`, target: key.field };
  return key;
}

/** What a view serves about its sort: the order it was asked to show its rows in, and a sentence when a stored one is not applied. */
export interface SortProjection {
  readonly sort?: ViewSort;
  readonly sortNote?: string;
}

/**
 * THE ONE PROJECTION of the layout fold into what a view serves. `stored` is
 * the fold's value for the view's sort prop (absent when none was ever set).
 * A stored sort is served only when this version can read it and every key
 * still names a column of the view's table; otherwise the view shows its rows
 * in the table's own order and `sortNote` says why. An empty sort is no sort.
 */
export function sortOfView(stored: string | undefined, ctx: SortContext): SortProjection {
  if (stored === undefined) return {};
  const parsed = parseSort(stored);
  if (parsed === undefined) return { sortNote: 'a sort is recorded for this view that this version cannot read, so its rows are shown in the table\'s own order' };
  if (parsed.length === 0) return {};
  if (ctx.layered === true) return { sortNote: `the sort recorded for this view is not one it can take (${layeredRefusal(ctx.viewId).refusal}), so it is not applied` };
  if (!ordersRows(ctx.chartKind)) return { sortNote: `the sort recorded for this view is not one it can take (${kindRefusal(ctx.viewId, ctx.chartKind).refusal}), so it is not applied` };
  const kept: SortKey[] = [];
  for (const key of parsed) {
    const judged = judgeSortKey(key, kept, ctx);
    if ('refusal' in judged) return { sortNote: `the sort recorded for this view is not one it can take (${judged.refusal}), so its rows are shown in the table's own order` };
    kept.push(judged);
  }
  return { sort: kept };
}

/**
 * A recorded sort as an ask for the sort door, so a bring-over (or an adopted
 * path) re-lands it through the one judge and never around it.
 */
export function sortAskOfRecorded(recorded: string): SortRefusal | { readonly ask: ViewSort } {
  const parsed = parseSort(recorded);
  if (parsed === undefined) return { refusal: 'the sort in this step is not one this version can read, so it cannot be landed again', target: 'sort' };
  return { ask: parsed };
}

function kindRefusal(viewId: string, chartKind: string | undefined): SortRefusal {
  const kinds = ROW_ORDERING_KINDS.map((kind) => `"${kind}"`).join(', ');
  return { refusal: `view "${viewId}" is drawn as a "${String(chartKind)}" chart, which does not order its rows; a sort is recorded on a view of a kind that does (${kinds}) or on one that declares no encoding`, target: viewId };
}

function layeredRefusal(viewId: string): SortRefusal {
  return { refusal: `view "${viewId}" is drawn in layers; a sort on a layered view is not in this version`, target: viewId };
}
