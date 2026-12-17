import { type Row, cellString, cellOf } from '../../data/index.js';

/** The two delimited text formats a spreadsheet opens without being asked twice. */
export type ExportFormat = 'csv' | 'tsv';

/** How many rows one page of the walk asks for. Pages exist so a 200k-row export is 20 windows, not one. */
export const EXPORT_PAGE_ROWS = 10_000;

/**
 * The most rows one export may carry.
 *
 * WHY this number: it is a POLICY, not a measurement. A 200k-row × ~10-column
 * file is tens of megabytes of text, which is the practical size for a single
 * in-memory string handed to a browser download. Past that the honest move is
 * not a bigger string, it is a different door (a server-side export). The
 * receipt SAYS when it truncated — omit, never deny.
 */
export const EXPORT_ROW_CEILING = 200_000;

/** The delimiter each format separates fields with. */
const DELIMITER: Record<ExportFormat, string> = { csv: ',', tsv: '\t' };

/**
 * Quote one field when it holds something the delimiter cannot survive.
 *
 * CSV: exactly RFC 4180 — quote a field containing the delimiter, a double
 * quote, CR or LF, and double the inner quotes.
 *
 * TSV: the SAME rule against the tab. Excel accepts quoted TSV, so there is no
 * reason to invent a second escaping story for the second format.
 *
 * NOT guarded, and deliberately: a cell that begins `=`, `+`, `-` or `@` rides
 * through exactly as it reads. Some spreadsheets EVALUATE such a cell on open
 * (the "CSV injection" class), and that is the READER's concern — prefixing a
 * quote or a tab would change a person's data to protect their spreadsheet, and
 * a body that no longer matches the rows its receipt addresses is the worse lie.
 * Said out loud in `README.md` so a reader can decide, and pinned by
 * `export.test.ts` so nobody turns this into a mangler later.
 */
function quoteField(text: string, format: ExportFormat): string {
  const delimiter = DELIMITER[format];
  const needs = text.includes(delimiter) || text.includes('"') || text.includes('\n') || text.includes('\r');
  return needs ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The header line plus one line per row, in the column order given.
 *
 * WHY '\n' and not RFC 4180's CRLF: every spreadsheet and every parser reads LF
 * line ends, and this file is a courtesy copy for a person to open — not a wire
 * protocol whose bytes another implementation must match.
 */
export function tabularText(columns: readonly string[], rows: readonly Row[], format: ExportFormat): string {
  const delimiter = DELIMITER[format];
  const line = (cells: readonly string[]): string => cells.map((c) => quoteField(c, format)).join(delimiter);
  const header = line(columns);
  const body = rows.map((row) => line(columns.map((c) => cellString(cellOf(row, c)))));
  return [header, ...body].join('\n');
}
