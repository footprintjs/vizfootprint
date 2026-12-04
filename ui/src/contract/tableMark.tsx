import { VizTable, type TableRow } from '../charts/VizTable.js';
import type { HostHandshake, RenderState } from './types.js';
import type { TableDisplayOptions } from '../charts/tableDisplay.js';

export interface TableRendererOptions extends TableDisplayOptions {
  /** Which fields to render, in order — the host knows its data shape. */
  readonly columns: readonly string[];
  /** The field a row click selects by. Default `'id'`. */
  readonly idField?: string;
  /** Optional column header overrides (field → display label). */
  readonly labels?: Readonly<Record<string, string>>;
}

export function tableMark(state: RenderState, handshake: HostHandshake, options: TableRendererOptions): JSX.Element {
  return (
    <VizTable
      viewId={handshake.viewId}
      data={state.rows as readonly TableRow[]}
      columns={options.columns}
      idField={options.idField}
      labels={options.labels}
      columnDisplay={options.columnDisplay}
      rowClassName={options.rowClassName}
      selection={state.selection}
      width={state.size.width}
      height={state.size.height}
      onEmit={handshake.callbacks.emit}
    />
  );
}
