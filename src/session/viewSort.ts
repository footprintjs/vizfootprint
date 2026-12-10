/**
 * A VIEW'S SORT: the order a view is asked to show its rows in — an ordered
 * list of keys, each a column, a direction and where missing values go.
 *
 * A person clicks a table header; an agent asks for "the most expensive
 * first". Either way the order of the rows changes what "the first row" is for
 * everyone who reads the view next, so the sort is an ACT: recorded, said in
 * words, undone by a step back, restored by a replay. It filters nothing:
 * every count stays what it was.
 *
 * THE SHAPE is the library's own sort key (`../data/types.ts` · `SortSpec`:
 * `{ field, dir, absent }`), the one every engine already orders a window by,
 * in the order the keys apply (the first key decides, the next breaks its
 * ties). It is TanStack Table's sorting state — an ordered list of
 * `{ id, desc }` — in the library's names (`id` is `field`, `desc: true` is
 * `dir: 'desc'`), with TanStack's `sortUndefined: 'first' | 'last'` as
 * `absent`. The empty list is "no sort": the rows in the table's own order.
 *
 * THE RECORD. A sort rides the layout note the record already has, as a view's
 * window does (`./viewWindow.ts`): scope `sort:<viewId>`, prop
 * {@link SORT_FIELD}, and a value this module alone writes and reads. No new
 * commit shape, no new checkpoint part; the fold that restores a layout on
 * undo, seek and branch restores a sort too. The stored value holds every key
 * WHOLE — `absent` is written even where it is the default — so the record is
 * exactly the order the view was asked to apply, never a default a later
 * version could read another way.
 */
import { LAYOUT_VIEW_PREFIX } from '../branches/index.js';
import type { SortSpec } from '../data/index.js';

/** One sort key as the record holds it: every part written, `absent` too. */
export interface SortKey {
  readonly field: string;
  readonly dir: 'asc' | 'desc';
  readonly absent: 'first' | 'last';
}

/** A view's sort, first key first. The empty list is no sort. */
export type ViewSort = readonly SortKey[];

/** What a `navigate` asks for: the whole order, first key first (`absent` defaults to `'last'`); `[]` shows the rows in the table's own order again. */
export type SortAsk = readonly SortSpec[];

/** The most keys one sort holds. */
export const SORT_MAX_KEYS = 8;

/**
 * THE CHART KINDS THAT ORDER ROWS — the one list. A view drawn as one of these
 * shows its rows in an order a person reads top to bottom, so a sort on it is
 * a fact about the screen. A bar, a line or a map draws marks placed by their
 * values, so "sorted" would be a claim nothing on screen keeps: the sort door
 * refuses it in words, and a stored one is not applied. A view that declares
 * no encoding is drawn by the host (a sheet, a list), so its sort is taken.
 */
export const ROW_ORDERING_KINDS: readonly string[] = ['table'];

/** Does a view of this declared chart kind order its rows? `undefined` (no declared encoding) does. */
export function ordersRows(chartKind: string | undefined): boolean {
  return chartKind === undefined || ROW_ORDERING_KINDS.includes(chartKind);
}

/** The layout prop a sort is stored under, inside its scope. */
export const SORT_FIELD = 'sort';

const SCOPE_PREFIX = 'sort:';

/** The layout scope a view's sort lands under: `sort:<viewId>`. */
export function sortScope(viewId: string): string {
  return `${SCOPE_PREFIX}${viewId}`;
}

/** The `viewId` a sort commit lands under: `layout:sort:<viewId>`. */
export function sortLayoutId(viewId: string): string {
  return `${LAYOUT_VIEW_PREFIX}${sortScope(viewId)}`;
}

/** The stored value, written in one fixed order (keys field, dir, absent), so the same sort is always the same bytes. */
export function encodeSort(sort: ViewSort): string {
  return JSON.stringify(sort.map((key) => ({ field: key.field, dir: key.dir, absent: key.absent })));
}

/**
 * Read a stored value back. `undefined` when it is not one this module wrote
 * (a host can land any string under a layout scope by hand, and an older
 * writer may hold another shape): the caller serves that as no sort plus a
 * note, never as a guessed order.
 */
export function parseSort(text: string): ViewSort | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!Array.isArray(raw) || raw.length > SORT_MAX_KEYS) return undefined;
  const out: SortKey[] = [];
  for (const entry of raw as unknown[]) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).length !== 3) return undefined;
    const { field, dir, absent } = entry as Record<string, unknown>;
    if (typeof field !== 'string' || field.length === 0) return undefined;
    if (dir !== 'asc' && dir !== 'desc') return undefined;
    if (absent !== 'first' && absent !== 'last') return undefined;
    if (out.some((key) => key.field === field)) return undefined;
    out.push({ field, dir, absent });
  }
  return out;
}
