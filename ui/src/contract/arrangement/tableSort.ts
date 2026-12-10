import type { TableSortState, VizTableProps } from '../../charts/VizTable.js';
import { sortFromLayoutValue, sortToLayoutValue } from '../../sheet/arrangement.js';
import type { RenderState, RendererCallbacks } from '../types.js';

/**
 * The table's sort props from one frame. A recorded sort the session served (`RenderState.sort`, the view's
 * typed sort act) wins and is drawn whole, with the session's note; otherwise a plain table orders by one
 * column of its arrangement, whose saved value and clear the sheet codec owns. Header gestures are reported
 * the same way either way (`onArrange`, `sort`), so the host decides which door records them.
 */
export function tableSortProps(
  arrangement: Readonly<Record<string, string>> | undefined,
  report: RendererCallbacks['onArrange'],
  recorded?: { readonly sort?: RenderState['sort']; readonly sortNote?: string },
): Pick<VizTableProps, 'sort' | 'onSortChange' | 'sortNotice'> {
  const onSortChange = report && { onSortChange: (next: TableSortState | null) =>
    report({ property: 'sort', value: sortToLayoutValue(next ? [next] : []) }) };
  if (recorded?.sort !== undefined) {
    return { sort: recorded.sort, ...(recorded.sortNote !== undefined && { sortNotice: recorded.sortNote }), ...onSortChange };
  }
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
    ...onSortChange,
  };
}
