import { holdsValue } from '../../../data/describeTable.js';
import { isRejection, cellOf, type PredicateClause } from '../../../data/index.js';
import { markQueryOf, rowsQueryOf } from '../../markQuery.js';
import { frameScaleOf, unaddressableClause, unaddressableValueRefusal } from '../../../encoding/index.js';
import type { MarkQuery, MarkCountResult, RowsQuery, RowsCountResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { COUNT_ROWS_READ_LIMIT } from './limits.js';
import { providerOf } from './providers.js';
import { holdsView } from './views.js';
import { nearestViews, nearestColumns } from '../changes/refusal.js';

export async function countMark(session: LiveSession, query: MarkQuery): Promise<MarkCountResult> {
  // the caller's object is read as plain own data, each field once: a getter is not run, and a throw is a refusal
  const asked = markQueryOf(query);
  if ('rejected' in asked) return { ok: false, reason: asked.reason, rejected: asked.rejected };
  const { viewId, field, value } = asked;
  if (!holdsView(session, viewId)) {
    const nearest = nearestViews(session, viewId);
    return { ok: false, reason: 'unknown-view', rejected: `no declared view "${viewId}"`, ...(nearest.length > 0 ? { nearest } : {}) };
  }
  const reach = await session.viewClauses({ viewId });
  if (!reach.ok) return { ok: false, reason: reach.reason, rejected: reach.rejected };
  const { table, provider, version, clauses, filters, columns } = reach;
  // a column the table does not have is said, with the closest ones — never counted as a clause nothing answers
  const column = 'rejected' in columns ? undefined : columns.find((c) => c.name === field);
  if (!('rejected' in columns) && column === undefined) {
    const nearest = nearestColumns(session, field, table, columns);
    return { ok: false, reason: 'unknown-field', rejected: `no column "${field}" in table "${table}"`, ...(nearest.length > 0 ? { nearest } : {}) };
  }
  // a value the column cannot hold is refused in the words a select of it is refused in (one owner, `../../../encoding/frame.ts`)
  const scale = column === undefined ? undefined : frameScaleOf(column.type);
  const unaddressable = unaddressableClause('point', value, scale);
  if (unaddressable !== null) return { ok: false, reason: 'unaddressable-value', rejected: unaddressableValueRefusal(`view "${viewId}"`, field, 'point', scale!, unaddressable.delivered) };
  const base = { ok: true as const, viewId, table };
  // behind the head over replaced rows, a count would be today's rows under that position's clauses: said, never served
  const unread = session.position.unreadBy(table, clauses);
  if (unread.length > 0) return { ...base, notJudged: unread };
  const mark: PredicateClause = { kind: 'match', field, values: [value] };
  const [rows, of] = await Promise.all([
    session.ask(table, provider, [...filters, mark], { mode: 'count' }),
    session.ask(table, provider, filters, { mode: 'count' }),
  ]);
  // the version law of every window: a refresh while the counts were out makes them counts of rows that are gone
  if (session.sourceVersion(table) !== version) return { ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the mark was counted — ask again` };
  if (isRejection(rows) || isRejection(of)) return { ...base, notJudged: 'count-refused' };
  return { ...base, rows: rows.count, of: of.count };
}

export async function countRows(session: LiveSession, query: RowsQuery): Promise<RowsCountResult> {
  // read as `countMark` reads its query: plain own data, each field once, no getter run
  const asked = rowsQueryOf(query);
  if ('rejected' in asked) return { ok: false, reason: asked.reason, rejected: asked.rejected };
  const { viewId, field } = asked;
  if (!holdsView(session, viewId)) {
    const nearest = nearestViews(session, viewId);
    return { ok: false, reason: 'unknown-view', rejected: `no declared view "${viewId}"`, ...(nearest.length > 0 ? { nearest } : {}) };
  }
  const reach = await session.viewClauses({ viewId });
  if (!reach.ok) return { ok: false, reason: reach.reason, rejected: reach.rejected };
  const { table, provider, version, clauses, filters, columns } = reach;
  if (field !== undefined && !('rejected' in columns) && !columns.some((c) => c.name === field)) {
    const nearest = nearestColumns(session, field, table, columns);
    return { ok: false, reason: 'unknown-field', rejected: `no column "${field}" in table "${table}"`, ...(nearest.length > 0 ? { nearest } : {}) };
  }
  const base = { ok: true as const, viewId, table };
  const unread = session.position.unreadBy(table, clauses);
  if (unread.length > 0) return { ...base, notJudged: unread };
  const moved = (): RowsCountResult => ({ ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the rows were counted — ask again` });
  // a whole view is one engine count
  if (field === undefined) {
    const of = await session.ask(table, provider, filters, { mode: 'count' });
    if (session.sourceVersion(table) !== version) return moved();
    return isRejection(of) ? { ...base, notJudged: 'count-refused' } : { ...base, rows: of.count, of: of.count };
  }
  // a cell holds a value by the library's one rule (`holdsValue`: null, a missing cell, NaN and an invalid Date hold
  // none). An engine that runs SQL landed NaN and an invalid Date as NULL (`../../../data/landing.ts`), so two counts, the
  // second under the IS NULL point, are that rule there, and no cell leaves the engine
  if (provider.capabilities.canEvaluateSQL) {
    const empty: PredicateClause = { kind: 'point', field, value: null };
    const [of, missing] = await Promise.all([session.ask(table, provider, filters, { mode: 'count' }), session.ask(table, provider, [...filters, empty], { mode: 'count' })]);
    if (session.sourceVersion(table) !== version) return moved();
    if (isRejection(of) || isRejection(missing)) return { ...base, notJudged: 'count-refused' };
    return { ...base, rows: of.count - missing.count, of: of.count };
  }
  // elsewhere (the memory engine) a NaN stays in the row and no clause names it: the column's cells are read back,
  // at most COUNT_ROWS_READ_LIMIT of them, and judged one by one. Past the limit, or when the engine hands back fewer
  // cells than it counted, the column is not judged: never a count of part of the rows
  const read = await session.ask(table, provider, filters, { mode: 'rows', columns: [field], limit: COUNT_ROWS_READ_LIMIT });
  if (session.sourceVersion(table) !== version) return moved();
  if (isRejection(read)) return { ...base, notJudged: 'count-refused' };
  const cells = read.rows ?? [];
  const unjudged = (why: string): RowsCountResult => ({ ...base, notJudged: 'over-limit', note: `${why}, so how many hold a value in ${JSON.stringify(field)} was not counted` });
  if (read.count > COUNT_ROWS_READ_LIMIT) return unjudged(`the view keeps ${read.count.toLocaleString('en-US')} rows, past the ${COUNT_ROWS_READ_LIMIT.toLocaleString('en-US')} cells a look at a column reads on this engine`);
  if (cells.length !== read.count) return unjudged(`the engine handed back ${String(cells.length)} of the view's ${String(read.count)} rows`);
  return { ...base, rows: cells.filter((row) => holdsValue(cellOf(row, field))).length, of: read.count };
}

/**
 * The saved selections an OLDER log recorded as annotations on selection
 * commits (the note's `field` names the commit, its `value` the name) —
 * read as one-condition pictures so nothing already recorded is lost.
 * Newest wins per commit and per name.
 */

/** How many rows the live selection keeps — the engine counts; no row is materialised. */
export async function selectedCount(session: LiveSession, table: string, clauses: readonly PredicateClause[], extent?: number, at?: string): Promise<number | null> {
  const provider = providerOf(session, table, at);
  if (!provider) return null;
  const res = await session.ask(table, provider, clauses, { mode: 'count', ...(extent !== undefined ? { extent } : {}) }, at);
  return isRejection(res) ? null : res.count;
}
