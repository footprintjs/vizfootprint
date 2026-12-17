/**
 * Export is a READ that carries its ADDRESS.
 *
 * Two laws govern this file, and they are the reason it is not a dispatch door:
 *
 * **Law A — copy and export are reads, not acts.** Nothing lands on the log.
 * Downloading the sheet does not change what the dashboard says, so there is no
 * act to record and no commit to cite. What leaves the system carries its
 * address instead: an `ExportReceipt` naming the table, the view, the version,
 * the cursor, the sort, the columns, the count, the range actually exported,
 * whether it truncated, and the clauses that reached the view. A reader holding
 * the receipt can come back to the exact state the file was read at. The cursor
 * is the address; the clauses are the courtesy copy.
 *
 * **Law B — the walk and the receipt live in the LIBRARY.** A consumer that
 * re-derived the pagination, the quoting and the receipt would be a second
 * author of the same law (`../../PACKAGING.md`, Law 3: a subpath is only for a
 * symbol whose PRESENCE changes what the barrel costs — a pure formatter does
 * not, so this rides the `session` barrel). The UI's whole job is to place a
 * form beside the grid and hand the files somewhere.
 *
 * **Two versions never share a file.** A version, a cursor, the PROJECTION or
 * the COUNT that changes between pages refuses the WHOLE export (`reason: 'moved'`) — the
 * same all-or-nothing discipline `README.md`, Law 1 states for acts. Half of one
 * version stapled to half of the next is a file no receipt can address. More
 * words refuse it for the same reason (`ExportWalkRefusal`): a page answered at
 * an offset nobody asked for, or with more rows than were asked for, cannot be
 * walked in order (`'misaligned'`); one answered short of the count it promised
 * cannot be walked to the end (`'short'`); a count that is not a whole number of
 * rows, or does not cover the door's own rows, cannot be stated (`'count'`); and
 * a row option that is not a number leaves no window to ask for (`'option'`).
 *
 * **No cell may abort an export.** `cellString` names every value shape a row can
 * hold and throws for none — an invalid `Date`, a nested `BigInt` and a circular
 * value are each a sentence in a cell, never a rejected promise upstream. It is
 * OWNED one layer down (`../data/cellText.ts`) and re-exported here under the
 * name it has always had: a find matches against the same text form, and a
 * search that read a cell differently from the export would be a second answer
 * to one question.
 */
import { compareSourceVersions } from '../source/version.js';
import { cellOf, cellString, type Row, type SortSpec } from '../data/index.js';
import type { InteractionSession } from './contract.js';
import type { ReachingClause } from './types.js';

// The text form is the data layer's, not this file's — see the header. Re-exported
// so `cellString` stays importable from `vizfootprint/session` for every consumer
// that already imports it from here.
export { cellString };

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

/**
 * The structural shape the walk needs from one window — satisfied by
 * `ViewQueryResult`'s `ok: true` arm, and by any mirror of it a host builds.
 *
 * `clauses` is OPTIONAL because a mirror over a door (the `vizfootprint/ui`
 * sheet port speaking to an HTTP endpoint) may not carry them. The receipt then
 * says the clauses were empty — which is the honest reading of "this window did
 * not tell me", since a receipt names what it KNOWS.
 */
export interface ExportWindow {
  readonly ok: true;
  readonly columns: readonly string[];
  readonly rows: readonly Row[];
  readonly rowIds: readonly string[];
  readonly positional: boolean;
  readonly key?: string;
  readonly count: number;
  readonly start: number;
  readonly version: string | null;
  readonly cursor: string | null;
  readonly clauses?: readonly ReachingClause[];
}

/**
 * The words the WALK itself mints, when the door refused nothing but the walk
 * cannot make one file: three about the pages, one about its own options and
 * one about the door's count. A door's own code (`ViewQueryRefusal` over
 * a session, `unreachable` over the sheet's HTTP port) rides through unchanged
 * beside them, which is why `reason` stays a `string` — this union names what
 * THIS file can be the author of.
 */
export type ExportWalkRefusal =
  /** A version, a cursor, the projection or the count changed between pages: two shapes never share a file. */
  | 'moved'
  /** A 3.x version cannot establish continuity between the pages. */
  | 'not-judged'
  /** A page answered no rows while rows remained: the end the count promised cannot be reached. */
  | 'short'
  /** A page answered a window starting somewhere other than where it was asked, or holding more rows than were asked for: the rows cannot be walked in order. */
  | 'misaligned'
  /** `pageRows` or `rowCeiling` was given and is not a finite number: there is no window to ask for, so no page was asked for. */
  | 'option'
  /** The door's count is not a whole number of rows, or does not cover the rows the door itself answered. */
  | 'count';

/** A window that was refused: the code to branch on, beside the sentence to show. */
export interface ExportRefusal {
  readonly ok: false;
  /** The door's own code, or an `ExportWalkRefusal` when the walk itself refused. */
  readonly reason: string;
  readonly rejected: string;
}

/** How the walk asks for one page. The consumer adapts whichever door it has. */
export type ExportAsk = (offset: number, limit: number) => Promise<ExportWindow | ExportRefusal>;

/**
 * The address of what left the system. Written beside the body, never instead
 * of it: the body is the data, the receipt is where the data was read.
 */
export interface ExportReceipt {
  readonly kind: 'vizfootprint-export';
  readonly table: string;
  readonly viewId?: string;
  readonly version: string | null;
  readonly cursor: string | null;
  readonly sort: readonly SortSpec[];
  readonly columns: readonly string[];
  readonly key?: string;
  readonly positional: boolean;
  /** How many rows the view holds — not how many were exported. */
  readonly count: number;
  /** The range that actually left: always from the top, however far it reached. */
  readonly exported: { readonly start: 0; readonly rows: number };
  /** True when the count exceeded the ceiling, so the body holds the first `ceiling` rows. */
  readonly truncated: boolean;
  readonly ceiling: number;
  /**
   * The clauses that reached the view — empty when the window carried none.
   * NEVER carries `fromLabel`: a def's declared labels can be renamed, and this
   * file is written to a `.receipt.json` a reader may hold for a long time — a
   * stale copy would have the receipt claim a name that no longer exists. `from`
   * (the address) is the durable fact; the label is presentation, resolved
   * fresh by whoever reads the receipt back through the session, never baked in.
   */
  readonly clauses: readonly ReachingClause[];
  /** When the export was taken. Optional so a receipt from a host with no clock is still a receipt. */
  readonly at?: string;
}

/**
 * The receipt's own copy of a clause, with `fromLabel` dropped — see
 * `ExportReceipt.clauses`'s WHY. Everything else rides through unchanged: the
 * receipt is the courtesy copy law B promises, not a second author of the
 * clause's other facts.
 */
function addressedClause(c: ReachingClause): ReachingClause {
  const { fromLabel: _fromLabel, ...rest } = c;
  return rest;
}

export interface ExportOptions {
  readonly table: string;
  readonly viewId?: string;
  readonly sort?: readonly SortSpec[];
  /**
   * The projection to ASK for — read by `exportFromSession` only. `exportWindows`
   * ignores it, because there the `ask` already carries the request it was built
   * with; and no receipt is written from it either way. The receipt's `columns`
   * are the ENGINE's answer, which may hold a declared key this never named.
   */
  readonly columns?: readonly string[];
  readonly format: ExportFormat;
  readonly pageRows?: number;
  readonly rowCeiling?: number;
  /** Injected so a test can pin `receipt.at`. */
  readonly now?: () => Date;
}

export type ExportResult =
  | {
      readonly ok: true;
      readonly body: string;
      readonly receipt: ExportReceipt;
      readonly names: { readonly body: string; readonly receipt: string };
    }
  | { readonly ok: false; readonly reason: string; readonly rejected: string };

/** A missing version or cursor is a real answer ("this table has none"), so it is named, not blanked. */
const label = (value: string | null): string => value ?? 'none';

/**
 * A count is a door's word, and the receipt repeats it. It must be a whole,
 * non-negative number of rows. Anything else is refused, never repaired: a
 * count read as 0 would write "this view is empty, and this file is all of it"
 * over rows the door had just delivered.
 */
function countSentence(count: unknown): string | null {
  if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) return null;
  const shown = typeof count === 'number' ? String(count) : `a value of type ${typeof count}`;
  return `the table answered a count of ${shown}, which is not a whole number of rows this file can state exactly — nothing was exported`;
}

/**
 * Did the page hold more rows than its own count has room for? Then the count
 * is understated, and a walk that stopped at it would drop rows the door holds
 * under a receipt saying the file is complete.
 */
function overCountSentence(page: ExportWindow, offset: number, count: number): string | null {
  if (offset + page.rows.length <= count) return null;
  return `the table answered ${page.rows.length} rows at offset ${offset} against a count of ${count} — its count does not cover its own rows`;
}

/**
 * Did the ground move under the walk? Compared against the FIRST page, because
 * that is the version, cursor and projection the receipt will claim.
 */
function movedSentence(first: ExportWindow, page: ExportWindow): string | null {
  if (page.version !== first.version) {
    return `the table moved while exporting (version ${label(first.version)} → ${label(page.version)}) — export again`;
  }
  if (page.cursor !== first.cursor) {
    return `the table moved while exporting (cursor ${label(first.cursor)} → ${label(page.cursor)}) — export again`;
  }
  // the COUNT is part of the ground too: the receipt states page 1's, and the walk stops at it
  if (page.count !== first.count) {
    return `the table moved while exporting (count ${String(first.count)} → ${String(page.count)}) — export again`;
  }
  // the PROJECTION is part of the ground: every line of the body is written in
  // page 1's columns, so a page answering different ones would ride into the file
  // as blank cells with its own column silently dropped — under a receipt naming
  // the columns of page 1. Same law, same refusal.
  if (page.columns.length !== first.columns.length || page.columns.some((name, at) => name !== first.columns[at])) {
    return `the projection changed while exporting (${first.columns.join(', ')} → ${page.columns.join(', ')}) — export again`;
  }
  return null;
}

/**
 * Did the door answer the window that was ASKED for? `start` is the door's own
 * word for where its rows begin, and every offset the walk computes is true only
 * while the two agree: a door that ignores `offset` would otherwise be walked
 * into a file of one page repeated, under a receipt claiming the whole range.
 */
function misalignedSentence(page: ExportWindow, offset: number, limit: number): string | null {
  if (page.start !== offset) {
    return `the table answered a window starting at row ${page.start} where row ${offset} was asked for — the rows cannot be walked in order`;
  }
  // more rows than were asked for is a window nobody asked for, too: cutting it to fit would hide that the door ignores `limit`
  if (page.rows.length > limit) {
    return `the table answered ${page.rows.length} rows where at most ${limit} were asked for — the rows cannot be walked in order`;
  }
  return null;
}

/**
 * Is a row-count option one the walk can use? Omitted (`undefined`, and `null`
 * which `??` treats the same) is the default. Anything else must be a finite number: `NaN` compares false
 * with every count, so the walk would export nothing and the receipt would say
 * it had not truncated; an infinite ceiling is written to JSON as `null`, a
 * receipt naming no ceiling at all.
 */
function optionSentence(name: 'pageRows' | 'rowCeiling', value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return null;
  // never `String(value)` on an object: a value with no usable `toString` would throw, and this file throws for nothing
  const shown = typeof value === 'number' ? String(value) : typeof value === 'string' ? JSON.stringify(value) : `a value of type ${typeof value}`;
  return `the export option ${name} must be a finite number of rows, and ${shown} is not — nothing was exported`;
}

/**
 * Walk pages of rows into one delimited body, and write the receipt that
 * addresses them.
 *
 * A refusal on ANY page refuses the whole export, and so does a version or
 * cursor that changed between pages. There is no partial export.
 */
export async function exportWindows(ask: ExportAsk, opts: ExportOptions): Promise<ExportResult> {
  // each option is read ONCE: the value that was judged is the value that is used
  const { pageRows: givenPageRows, rowCeiling: givenCeiling } = opts;
  const badOption = optionSentence('pageRows', givenPageRows) ?? optionSentence('rowCeiling', givenCeiling);
  if (badOption !== null) return { ok: false, reason: 'option', rejected: badOption };
  const pageRows = Math.max(1, Math.trunc(givenPageRows ?? EXPORT_PAGE_ROWS));
  const ceiling = Math.max(0, Math.trunc(givenCeiling ?? EXPORT_ROW_CEILING));

  const first = await ask(0, pageRows);
  if (!first.ok) return { ok: false, reason: first.reason, rejected: first.rejected };
  const askedElsewhere = misalignedSentence(first, 0, pageRows);
  if (askedElsewhere !== null) return { ok: false, reason: 'misaligned', rejected: askedElsewhere };
  const badCount = countSentence(first.count) ?? overCountSentence(first, 0, first.count);
  if (badCount !== null) return { ok: false, reason: 'count', rejected: badCount };

  const count = first.count;
  // the ceiling bounds the WALK, never the count: the receipt keeps saying how many rows the view holds
  const target = Math.min(count, ceiling);
  const rows: Row[] = first.rows.slice(0, target);

  while (rows.length < target) {
    const offset = rows.length;
    const limit = Math.min(pageRows, target - offset);
    const page = await ask(offset, limit);
    if (!page.ok) return { ok: false, reason: page.reason, rejected: page.rejected };
    // a later page's count is judged by the same rule as the first, BEFORE it is compared: a count
    // of NaN or "10" is a bad count, not a table that moved
    const badPageCount = countSentence(page.count);
    if (badPageCount !== null) return { ok: false, reason: 'count', rejected: badPageCount };
    if (compareSourceVersions(first.version, page.version) === 'not-judged') {
      return { ok: false, reason: 'not-judged', rejected: 'A page version was named with the 3.x check. Continuity across these pages cannot be judged.' };
    }
    const moved = movedSentence(first, page);
    if (moved !== null) return { ok: false, reason: 'moved', rejected: moved };
    const elsewhere = misalignedSentence(page, offset, limit);
    if (elsewhere !== null) return { ok: false, reason: 'misaligned', rejected: elsewhere };
    if (page.rows.length === 0) {
      // a port that answers no rows where rows were promised cannot be walked to the end;
      // refusing says so, where a short body would look like a complete one
      return { ok: false, reason: 'short', rejected: `the table answered no rows at offset ${offset} while ${target - offset} of ${count} remained — export again` };
    }
    for (const row of page.rows) rows.push(row); // never spread: a host's page can hold more rows than one call takes arguments
  }

  // the engine's projection, key included — never the columns ASKED for, which may have left the key out
  const columns = first.columns;
  const receipt: ExportReceipt = {
    kind: 'vizfootprint-export',
    table: opts.table,
    ...(opts.viewId !== undefined ? { viewId: opts.viewId } : {}),
    version: first.version,
    cursor: first.cursor,
    sort: opts.sort ?? [],
    columns,
    ...(first.key !== undefined ? { key: first.key } : {}),
    positional: first.positional,
    count,
    exported: { start: 0, rows: rows.length },
    truncated: count > ceiling,
    ceiling,
    clauses: (first.clauses ?? []).map(addressedClause),
    at: (opts.now ?? (() => new Date()))().toISOString(),
  };

  return {
    ok: true,
    body: tabularText(columns, rows, opts.format),
    receipt,
    names: { body: `${opts.table}.${opts.format}`, receipt: `${opts.table}.receipt.json` },
  };
}

/**
 * The same walk over a live session's `viewQuery` — the one-call door a host
 * reaches for.
 *
 * WHY the undefined fields ride explicitly: on `ViewQuery` an absent field and
 * an `undefined` one mean the same thing (no view / the columns visible at the
 * cursor / no sort), so passing them straight through keeps this a single
 * expression instead of four conditional spreads.
 */
export function exportFromSession(session: Pick<InteractionSession, 'viewQuery'>, opts: ExportOptions): Promise<ExportResult> {
  return exportWindows(
    (offset, limit) =>
      session.viewQuery({
        table: opts.table,
        viewId: opts.viewId,
        columns: opts.columns,
        sort: opts.sort,
        offset,
        limit,
      }),
    opts,
  );
}
