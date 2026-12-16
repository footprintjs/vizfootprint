import { useRef, useState } from 'react';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';

export type SortDirection = 'asc' | 'desc';

export interface TableSortState {
  readonly field: string;
  readonly dir: SortDirection;
  /** Where missing values go. Left out, they go last. */
  readonly absent?: 'first' | 'last';
}

/** What a host supplies: one key, the whole order first key first (TanStack Table's sorting state, in the library's names), or null for source order. */
export type TableSortOrder = TableSortState | readonly TableSortState[] | null;

/** One header request: one key, or null. */
type Sort = TableSortState | null;
/** An order the rows are drawn in: at least one key, or null. */
type Order = readonly TableSortState[] | null;
type Request = { sort: Sort; ordinal: number };

/** A supplied order as a list: one key is a list of one, and an empty list is source order. */
export function orderOf(saved: TableSortOrder): Order {
  if (saved === null) return null;
  if (!Array.isArray(saved)) return [saved as TableSortState];
  return saved.length === 0 ? null : saved;
}

/** Does the drawn order answer this request? A request is one key, so an order of several keys answers none. */
function answers(request: Sort, order: Order) {
  if (request === null || order === null) return request === order;
  return order.length === 1 && order[0]!.field === request.field && order[0]!.dir === request.dir;
}

/** Rows draw the host's order. Header gestures also account for requests made since that draw. */
export function useTableSort(saved: TableSortOrder | undefined, onChange?: (next: Sort) => void, settledSortRequests?: number) {
  const [local, setLocal] = useState<Sort>(null);
  const sort: Order = saved === undefined ? orderOf(local) : orderOf(saved);
  const pending = useRef<Request[]>([]);
  const issued = useRef(0);

  useIsomorphicLayoutEffect(() => {
    // An intermediate draw can describe the first of several requested orders.
    // A different authoritative order (for example after refusal) replaces those requests.
    const requests = pending.current;
    if (!requests.length) return;
    if (saved === undefined || !onChange) {
      requests.length = 0;
      return;
    }
    if (settledSortRequests !== undefined) {
      pending.current = requests.filter(request => request.ordinal > settledSortRequests);
      return;
    }
    if (answers(requests[requests.length - 1]!.sort, sort)) {
      requests.length = 0;
      return;
    }
    const accepted = requests.findIndex(request => answers(request.sort, sort));
    requests.splice(0, accepted < 0 ? requests.length : accepted + 1);
  });

  function cycle(field: string) {
    // a header cycles the FIRST key: none -> ascending -> descending -> none, and the click asks for that one key
    const previous = pending.current.length ? pending.current[pending.current.length - 1]!.sort : sort?.[0] ?? null;
    const dir = previous?.field === field ? previous.dir : undefined;
    const next: Sort = dir === 'desc' ? null : { field, dir: dir === 'asc' ? 'desc' : 'asc' };
    if (saved === undefined) {
      setLocal(next);
      onChange?.(next);
      return;
    }
    const request = { sort: next, ordinal: ++issued.current };
    pending.current.push(request);
    try {
      onChange!(next);
    } catch (error) {
      pending.current = pending.current.filter(entry => entry !== request);
      throw error;
    }
  }

  return { sort, cycle: saved === undefined || onChange ? cycle : undefined };
}
