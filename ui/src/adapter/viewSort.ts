/**
 * A VIEW'S SORT, as the adapter reads it off the wire and sends it back.
 *
 * Reading: `views[].sort` is kept only as the session serves it — a list of
 * whole keys (`field`, `dir`, `absent`) — and `views[].sortNote` only when it
 * is text. A malformed sort is DROPPED whole, never repaired: a sort with one
 * key dropped is another order, and the table's own order is the honest picture
 * of a sort that cannot be read.
 *
 * Sending: `SessionView.setSort` asks the sort door with the whole order, and
 * says the act in the session's own words (`sortOrderWords`).
 */
import { sortOrderWords, type SortAsk, type SortKey, type ViewSort } from 'vizfootprint/session';
import { own } from './linkedView.js';

const isKey = (v: unknown): v is SortKey => {
  const field = own(v, 'field');
  const dir = own(v, 'dir');
  const absent = own(v, 'absent');
  return typeof field === 'string' && field.length > 0 && (dir === 'asc' || dir === 'desc') && (absent === 'first' || absent === 'last');
};

/** `views[].sort` and `views[].sortNote` off one wire row, each kept only when it is what the session serves. */
export function sortOf(row: unknown): { readonly sort?: ViewSort; readonly sortNote?: string } {
  const raw = own(row, 'sort');
  const note = own(row, 'sortNote');
  const whole = Array.isArray(raw) && raw.length > 0 && raw.every(isKey);
  return {
    ...(whole ? { sort: (raw as SortKey[]).map((k) => ({ field: k.field, dir: k.dir, absent: k.absent })) } : {}),
    ...(typeof note === 'string' ? { sortNote: note } : {}),
  };
}

/** The words an asked sort lands with when the host gives none: the session's words for an order. */
export function sortIntentOf(viewId: string, sort: SortAsk): string {
  if (sort.length === 0) return `cleared the sort on ${viewId}`;
  return `sorted ${viewId} ${sortOrderWords(sort.map((k) => ({ field: k.field, dir: k.dir, absent: k.absent ?? 'last' })))}`;
}
