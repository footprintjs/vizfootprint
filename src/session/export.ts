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
import { cellString, type Row } from '../data/index.js';
import { type ExportAsk, type ExportOptions, type ExportResult, type ExportReceipt, addressedClause } from './export/contract.js';
import { optionSentence, misalignedSentence, countSentence, overCountSentence, movedSentence } from './export/messages.js';
import { EXPORT_PAGE_ROWS, EXPORT_ROW_CEILING, tabularText } from './export/tabular.js';
import { compareSourceVersions } from '../source/version.js';
import type { InteractionSession } from './contract.js';
export { type ExportFormat, EXPORT_PAGE_ROWS, EXPORT_ROW_CEILING, tabularText } from './export/tabular.js';
export type { ExportWindow, ExportWalkRefusal, ExportRefusal, ExportAsk, ExportReceipt, ExportOptions, ExportResult } from './export/contract.js';

// The text form is the data layer's, not this file's — see the header. Re-exported
// so `cellString` stays importable from `vizfootprint/session` for every consumer
// that already imports it from here.
export { cellString };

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
