import { useLayoutEffect, useRef, useState } from 'react';

export type SortDirection = 'asc' | 'desc';

export interface TableSortState {
  readonly field: string;
  readonly dir: SortDirection;
}

type Sort = TableSortState | null;
type Request = { sort: Sort; ordinal: number };

function sameOrder(a: Sort, b: Sort) {
  return a?.field === b?.field && a?.dir === b?.dir;
}

/** Rows draw the host's order. Header gestures also account for requests made since that draw. */
export function useTableSort(saved: Sort | undefined, onChange?: (next: Sort) => void, settledSortRequests?: number) {
  const [local, setLocal] = useState<Sort>(null);
  const sort = saved === undefined ? local : saved;
  const pending = useRef<Request[]>([]);
  const issued = useRef(0);

  useLayoutEffect(() => {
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
    if (sameOrder(requests[requests.length - 1]!.sort, sort)) {
      requests.length = 0;
      return;
    }
    const accepted = requests.findIndex(request => sameOrder(request.sort, sort));
    requests.splice(0, accepted < 0 ? requests.length : accepted + 1);
  });

  function cycle(field: string) {
    const previous = pending.current.length ? pending.current[pending.current.length - 1]!.sort : sort;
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
