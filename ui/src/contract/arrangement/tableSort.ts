import type { TableSortState, VizTableProps } from '../../charts/VizTable.js';
import { sortFromLayoutValue, sortToLayoutValue } from '../../sheet/arrangement.js';
import type { RendererCallbacks } from '../types.js';

/** A plain table orders by one column. The sheet codec owns the saved value and its clear. */
export function tableSortProps(
  arrangement: Readonly<Record<string, string>> | undefined,
  report: RendererCallbacks['onArrange'],
): Pick<VizTableProps, 'sort' | 'onSortChange' | 'sortNotice'> {
  const saved = arrangement?.sort;
  const keys = sortFromLayoutValue(saved);
  const key = keys?.length === 1 ? keys[0] : undefined;
  let sortNotice: string | undefined;
  if (keys && keys.length > 1) {
    sortNotice = 'This table cannot apply multiple sort keys. Rows are shown in the supplied order.';
  } else if (key?.absent !== undefined) {
    sortNotice = 'This table cannot apply a saved sort with explicit blank placement. Rows are shown in the supplied order.';
  } else if (saved && !keys) {
    sortNotice = 'This table could not read the saved sort. Rows are shown in the supplied order.';
  }
  return {
    ...(arrangement !== undefined && { sort: sortNotice ? null : key ?? null, sortNotice }),
    ...(report && { onSortChange: (next: TableSortState | null) =>
      report({ property: 'sort', value: sortToLayoutValue(next ? [next] : []) }) }),
  };
}
