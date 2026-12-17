/**
 * A ROW ID, READ ONCE INTO ITS TEXT. Every place that names a row by id (a
 * chart's hover, a table's row, the locate port, the rows under a person's
 * pointer, the id the session mints for a keyed row, the session's key join)
 * reads the id cell through this one rule, so a host whose rows are named by
 * numbers and a host whose rows are named by text link the same rows:
 *
 * - text is its own id, exactly as written (`'01'` stays `'01'`, `' a'` keeps its space);
 * - a number within 2^53 − 1 of zero (`Number.MAX_SAFE_INTEGER`) is its
 *   shortest round-trip decimal, the spelling JavaScript gives it: a whole
 *   number is its plain decimal (`42` → `'42'`, `-7` → `'-7'`, `-0` → `'0'`),
 *   a fraction its shortest exact spelling (`0.1` → `'0.1'`);
 * - a bigint is its plain decimal, at any size (`10n` → `'10'`): it is exact;
 * - anything else names no row: `undefined`. That is `NaN`, an infinity, a
 *   boolean, `null`, an object, and a number past 2^53 − 1 from zero.
 *
 * WHY a number that large names no row: past 2^53 − 1 a number cannot hold
 * every whole number, so a 64-bit id read as a JavaScript number may have lost
 * digits on the way in (`9007199254740993` arrives as `9007199254740992`), and
 * two rows could share one name. A link drawn on that name would claim more than
 * the data holds. Such ids are exact as text or as bigints.
 *
 * WHY a fraction still names a row: equal numbers have equal spellings and
 * unequal numbers unequal ones, so its name is exact; refusing it would also
 * split a chart from the session, which names a keyed row by the same text.
 *
 * So `1`, `1n` and `'1'` name the same row, and `'01'` and `1` do not: text is
 * text, and a number is never read out of it. Two rows of one table whose ids
 * read alike are one name held twice; a join by key refuses it and says which
 * kinds of cell hold it (`../session/rowPlacement.ts`).
 */
export function rowIdText(cell: unknown): string | undefined {
  if (typeof cell === 'string') return cell;
  if (typeof cell === 'bigint') return String(cell);
  return typeof cell === 'number' && Math.abs(cell) <= Number.MAX_SAFE_INTEGER ? String(cell) : undefined;
}

/** Each id once, in first-seen order; a row with no id is skipped. What a mark SAYS on the `hover` verb. */
export function distinctIds(ids: Iterable<string | undefined>): string[] {
  const seen = new Set<string>();
  for (const id of ids) if (id !== undefined) seen.add(id);
  return [...seen];
}
