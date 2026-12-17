import type { ExportWindow } from './contract.js';

/** A missing version or cursor is a real answer ("this table has none"), so it is named, not blanked. */
const label = (value: string | null): string => value ?? 'none';

/**
 * A count is a door's word, and the receipt repeats it. It must be a whole,
 * non-negative number of rows. Anything else is refused, never repaired: a
 * count read as 0 would write "this view is empty, and this file is all of it"
 * over rows the door had just delivered.
 */
export function countSentence(count: unknown): string | null {
  if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) return null;
  const shown = typeof count === 'number' ? String(count) : `a value of type ${typeof count}`;
  return `the table answered a count of ${shown}, which is not a whole number of rows this file can state exactly — nothing was exported`;
}

/**
 * Did the page hold more rows than its own count has room for? Then the count
 * is understated, and a walk that stopped at it would drop rows the door holds
 * under a receipt saying the file is complete.
 */
export function overCountSentence(page: ExportWindow, offset: number, count: number): string | null {
  if (offset + page.rows.length <= count) return null;
  return `the table answered ${page.rows.length} rows at offset ${offset} against a count of ${count} — its count does not cover its own rows`;
}

/**
 * Did the ground move under the walk? Compared against the FIRST page, because
 * that is the version, cursor and projection the receipt will claim.
 */
export function movedSentence(first: ExportWindow, page: ExportWindow): string | null {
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
export function misalignedSentence(page: ExportWindow, offset: number, limit: number): string | null {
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
export function optionSentence(name: 'pageRows' | 'rowCeiling', value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return null;
  // never `String(value)` on an object: a value with no usable `toString` would throw, and this file throws for nothing
  const shown = typeof value === 'number' ? String(value) : typeof value === 'string' ? JSON.stringify(value) : `a value of type ${typeof value}`;
  return `the export option ${name} must be a finite number of rows, and ${shown} is not — nothing was exported`;
}
