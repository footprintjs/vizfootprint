import type { TableSortState, VizTableProps } from '../../charts/VizTable.js';
import { sortFromLayoutValue, sortToLayoutValue } from '../../sheet/arrangement.js';
import type { RendererCallbacks } from '../types.js';

/** A plain table orders by one column. The sheet codec owns the saved value and its clear. */
export function tableSortProps(
  arrangement: Readonly<Record<string, string>> | undefined,
  report: RendererCallbacks['onArrange'],
): Pick<VizTableProps, 'sort' | 'onSortChange'> {
  const keys = sortFromLayoutValue(arrangement?.sort);
  const sort = keys?.length === 1 ? keys[0] : undefined;
  return {
    ...(arrangement !== undefined && { sort: sort ?? null }),
    ...(report && { onSortChange: (next: TableSortState | null) =>
      report({ property: 'sort', value: sortToLayoutValue(next ? [next] : []) }) }),
  };
}
