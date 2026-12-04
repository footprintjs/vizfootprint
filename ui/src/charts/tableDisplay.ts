import type { TableRow } from './VizTable.js';

export interface TableColumnDisplay {
  /** Text for a non-null cell. The host receives the original cell and row. */
  readonly format?: (value: unknown, row: TableRow) => string;
  /** Text for null or undefined. Defaults to an em dash. */
  readonly missingText?: string;
  readonly className?: (value: unknown, row: TableRow) => string | undefined;
}

export interface TableDisplayOptions {
  readonly columnDisplay?: Readonly<Record<string, TableColumnDisplay>>;
  readonly rowClassName?: (row: TableRow) => string | undefined;
}

export function displayFor(
  columns: TableDisplayOptions['columnDisplay'],
  field: string,
): TableColumnDisplay | undefined {
  return columns && Object.hasOwn(columns, field) ? columns[field] : undefined;
}

export function cellText(value: unknown, row: TableRow, display?: TableColumnDisplay): string {
  if (value == null) return display?.missingText ?? '—';
  return display?.format ? display.format(value, row) : String(value);
}

export function addClass(base: string | undefined, extra: string | undefined): string | undefined {
  if (!extra) return base;
  return base ? base + ' ' + extra : extra;
}
