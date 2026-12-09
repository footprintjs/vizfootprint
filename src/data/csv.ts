/**
 * csv — a hand-rolled, RFC-4180-enough CSV parser (D24 build step 2: "no new
 * heavy dep"). The memory engine is meant to be the always-on, zero-extra-
 * install engine (D24: "the X4-proven pattern"); pulling in a parsing
 * library for it would undercut that.
 *
 * Covers: quoted fields, embedded delimiters/newlines inside quotes,
 * doubled-quote escaping (`""` -> `"`), CRLF and bare-LF line endings, an
 * optional trailing newline, and a header row. Does NOT cover: alternate
 * delimiters beyond the single configurable `delimiter` character, BOM
 * stripping beyond a leading UTF-8 BOM, or multi-char delimiters — out of
 * scope for what L2/L1 ever need to load (small demo/test datasets), and
 * documented here rather than silently mishandled.
 *
 * Type sniffing mirrors DuckDB's own `read_csv` default
 * (`auto_detect: true`, `@uwdata/mosaic-sql/dist/src/load/load.js:12`): each
 * column is inferred from its values, not declared up front.
 */

import { setCell } from './rowRecord.js';
import type { ColumnType, Row } from './types.js';

export interface ParsedCSV {
  readonly header: readonly string[];
  /** Raw string cells, NOT yet type-sniffed — see `sniffRows`. */
  readonly rows: ReadonlyArray<Record<string, string>>;
}

/**
 * One record of delimited text, BY POSITION: what the file says, before any
 * keying by a header name.
 */
export interface CSVRecord {
  /** The cells as written, in order. `cells.length` is how many cells the record carried: a short row is short here, a long row long. */
  readonly cells: readonly string[];
  /** The line of the text the record starts on, counted from 1. A line break inside quotes moves the next record's line on. */
  readonly line: number;
}

/** A quote that opened and never closed: everything from it to the end of the text was read into one cell. */
export interface CSVOpenQuote {
  /** The line the quote opened on, counted from 1. */
  readonly line: number;
  /** How many lines after that one were read into the open cell: every line to the end of the text. */
  readonly swallowed: number;
}

/** Every record of a delimited text, in order, and the quote still open at its end, if one is. */
export interface CSVRecords {
  readonly records: readonly CSVRecord[];
  /** Present only when the text ends inside quotes. */
  readonly openQuote?: CSVOpenQuote;
}

const BOM = '\uFEFF';

/**
 * Read delimited text into records BY POSITION — the one tokenizer here.
 * `parseCSV` keys these by its header; a reader that must keep a repeated
 * header cell, count a row's cells, or name the line a record starts on reads
 * these instead.
 *
 * State machine over characters — no regex backtracking risk on adversarial
 * input, and every quote/delimiter/newline rule is one `if` away from its
 * citation above. It counts and never judges: a record with more or fewer
 * cells than another is handed back as it is, with its line, and what that
 * means is the caller's question.
 *
 * Two laws decide where a record ends. A line end outside quotes (`\n`,
 * `\r\n`, or a lone `\r`) ends one; a line end inside quotes is part of the
 * cell. And the text's LAST line is a record only when something is written
 * on it — a cell's text, a delimiter or a quoted cell: a file that ends with a
 * line end has no empty record after it, and a last line holding only `""` is
 * a record of one empty cell, with or without a line end after it. An empty
 * line anywhere else is a record of one empty cell: for a one-column table
 * that IS an empty cell, and dropping it would drop data.
 *
 * The delimiter is exactly one character, and not a quote or a line end; any
 * other is refused with a sentence (`RangeError`), before the text is read.
 */
export function readCSVRecords(text: string, options: { delimiter?: string } = {}): CSVRecords {
  const delimiter = options.delimiter ?? ',';
  const problem = delimiterProblem(delimiter);
  if (problem !== undefined) throw new RangeError(`readCSVRecords: the delimiter ${JSON.stringify(delimiter)} ${problem} — a delimiter is exactly one character, and not a quote, a carriage return or a line feed`);
  return tokenize(text, delimiter, true);
}

/** What is wrong with a delimiter, or `undefined`. One character is one code point: an astral one is two UTF-16 units and never matches one. */
function delimiterProblem(delimiter: string): string | undefined {
  if (typeof delimiter !== 'string') return 'is not text';
  if (delimiter.length !== 1) return delimiter.length === 0 ? 'is empty' : `is ${String(delimiter.length)} characters long`;
  if (delimiter === '"') return 'is the quote';
  if (delimiter === '\r' || delimiter === '\n') return 'ends a line';
  return undefined;
}

/**
 * The tokenizer itself. `quotedLastLine` keeps a last line written as only
 * `""` (no line end after it) as a record of one empty cell — the records'
 * law; `parseCSV` reads it as it always did, as no record.
 */
function tokenize(text: string, delimiter: string, quotedLastLine: boolean): CSVRecords {
  const src = text.startsWith(BOM) ? text.slice(1) : text;

  const records: CSVRecord[] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;
  let line = 1;
  let start = 1;
  let openedAt = 0;
  /** A quoted cell was opened on the current line. */
  let quoted = false;
  let i = 0;
  const n = src.length;

  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    endField();
    records.push({ cells: row, line: start });
    row = [];
    quoted = false;
  };

  while (i < n) {
    const c = src[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      // A line break inside quotes stays in the cell, and still moves the line on: `\r\n` once, a lone `\r` or `\n` once.
      if (c === '\r' || (c === '\n' && src[i - 1] !== '\r')) line += 1;
      field += c;
      i += 1;
      continue;
    }
    if (c === '"' && field.length === 0) {
      inQuotes = true;
      quoted = true;
      openedAt = line;
      i += 1;
      continue;
    }
    if (c === delimiter) {
      endField();
      i += 1;
      continue;
    }
    if (c === '\r' || c === '\n') {
      // Consume a lone \r, a lone \n or a \r\n pair as one row terminator.
      endRow();
      i += c === '\r' && src[i + 1] === '\n' ? 2 : 1;
      line += 1;
      start = line;
      continue;
    }
    field += c;
    i += 1;
  }
  // Trailing field/row (no terminating newline), but skip a last line on which
  // nothing is written (the common "file ends with a newline" case).
  if (field.length > 0 || row.length > 0 || (quotedLastLine && quoted)) {
    endRow();
  }
  if (!inQuotes) return { records };
  // The open cell runs to the end of the text: every line after the one it
  // opened on is inside it. A text that ends with a line end has no line after
  // that line end, so it is not counted.
  const lastLine = /[\r\n]$/.test(src) ? line - 1 : line;
  return { records, openQuote: { line: openedAt, swallowed: lastLine - openedAt } };
}

/**
 * Tokenize one CSV document into a header row + string-cell data rows: the
 * records of {@link readCSVRecords}, the first as the header and every other
 * keyed by it.
 *
 * Keying by name is where a repeated header cell collapses into one key and a
 * cell past the header's width has no name to go under: what the file said by
 * position is in {@link readCSVRecords}, and this answers by name only.
 *
 * Two things it keeps as it always was, where {@link readCSVRecords} differs: a
 * last line written as only `""` with no line end after it is no row here, and
 * the delimiter is not judged — an empty or longer one never matches, so every
 * line is one cell.
 */
export function parseCSV(text: string, options: { delimiter?: string } = {}): ParsedCSV {
  const [first, ...dataRows] = tokenize(text, options.delimiter ?? ',', false).records;
  if (!first) return { header: [], rows: [] };
  const header = first.cells;

  // Deliberately does NOT special-case blank lines: for a single-column
  // table a blank line and an explicit empty cell are indistinguishable, so
  // guessing would silently drop real data. A stray blank line elsewhere in
  // a file produces one short row (missing trailing cells read as `''` via
  // `cells[idx] ?? ''` below) rather than a fabricated correction.
  // Each cell is written as the row's own (./rowRecord.ts · setCell), so a
  // header named `__proto__` or `constructor` is a column like any other.
  const parsedRows: Record<string, string>[] = dataRows.map(({ cells }) => {
    const obj: Record<string, string> = {};
    header.forEach((h, idx) => {
      setCell(obj, h, cells[idx] ?? '');
    });
    return obj;
  });

  return { header, rows: parsedRows };
}

/** One column's sniffed type, from its raw string values. Empty cells are skipped when deciding. */
function sniffColumnType(values: readonly string[]): ColumnType {
  let sawAny = false;
  let allNumber = true;
  let allBoolean = true;
  for (const raw of values) {
    if (raw === '') continue; // null cell — does not disqualify a type
    sawAny = true;
    if (allNumber && !isNumericLiteral(raw)) allNumber = false;
    if (allBoolean && !isBooleanLiteral(raw)) allBoolean = false;
    if (!allNumber && !allBoolean) break;
  }
  if (!sawAny) return 'unknown';
  if (allBoolean) return 'boolean';
  if (allNumber) return 'number';
  return 'string';
}

function isNumericLiteral(raw: string): boolean {
  if (raw.trim() === '') return false;
  return Number.isFinite(Number(raw));
}

function isBooleanLiteral(raw: string): boolean {
  const lower = raw.toLowerCase();
  return lower === 'true' || lower === 'false';
}

function sniffCell(raw: string, type: ColumnType): unknown {
  if (raw === '') return null;
  switch (type) {
    case 'number':
      return Number(raw);
    case 'boolean':
      return raw.toLowerCase() === 'true';
    default:
      return raw;
  }
}

export interface SniffedCSV {
  readonly header: readonly string[];
  readonly columnTypes: Readonly<Record<string, ColumnType>>;
  readonly rows: readonly Row[];
}

/** Parse + type-sniff a CSV document into ready-to-filter `Row`s. */
export function parseCSVTyped(text: string, options?: { delimiter?: string }): SniffedCSV {
  const { header, rows } = parseCSV(text, options);
  const columnTypes: Record<string, ColumnType> = {};
  for (const h of header) {
    /* v8 ignore next -- the `?? ''` fallback is structurally unreachable: `rows` here is
     * `parseCSV(text, options)`'s OWN output, whose row-building (above, `r[idx] ?? ''`) already
     * guarantees every row object has an entry for every `h` in this SAME `header`. */
    setCell(columnTypes, h, sniffColumnType(rows.map((r) => r[h] ?? '')));
  }
  const typedRows: Row[] = rows.map((r) => {
    const out: Row = {};
    for (const h of header) {
      /* v8 ignore next -- same reason as the `?? ''` above: `r` always already has key `h`. */
      setCell(out, h, sniffCell(r[h] ?? '', columnTypes[h]!));
    }
    return out;
  });
  return { header, columnTypes, rows: typedRows };
}
