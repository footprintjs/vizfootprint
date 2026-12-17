import { rowIdOf } from '../../rowIdentity.js';
import { isRejection } from '../../../data/index.js';
import type { FindQuery, FindInViewResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { askFind } from './engine.js';

export async function findInView(session: LiveSession, query: FindQuery): Promise<FindInViewResult> {
  const reach = await session.viewClauses(query);
  if (!reach.ok) return reach;
  const { table, provider, version, sorted, filters, key } = reach;
  // A find is ONE NEW QUESTION ON THE PORT, and not every engine answers it:
  // only the engine can say where the next match is without walking the table,
  // so a session that "helped" by scanning rows itself would be answering a
  // different question at a different cost. Refused in words instead.
  // bound to its provider, so a host's own provider written with `this` still works
  const find = provider.find?.bind(provider);
  if (find === undefined || provider.capabilities.canFind !== true) {
    return { ok: false, reason: 'unsupported-find', rejected: `the ${provider.engine} engine cannot find — filter instead` };
  }
  // where to look: the caller's columns, or the TEXT ones at the cursor — a
  // person typing letters means the columns that hold letters (a number column
  // is searchable as its digits, but only when it is NAMED)
  let columns = query.columns;
  if (columns === undefined) {
    // the SAME reading the clauses were judged against (`ViewReach.columns`) — never a second one
    if ('rejected' in reach.columns) return { ok: false, reason: 'no-columns', rejected: reach.columns.rejected };
    columns = reach.columns.filter((c) => c.type === 'string').map((c) => c.name);
  }
  if (columns.length === 0) {
    return { ok: false, reason: 'no-columns', rejected: `no text column to look in on table "${table}" — name the columns to search` };
  }
  const cursor = session._cursor;
  const res = await askFind(session, table, find, filters, {
    text: query.text,
    columns,
    from: query.from,
    direction: query.direction,
    ...(sorted ? { sort: query.sort } : {}),
  });
  if (isRejection(res)) {
    /* v8 ignore next -- every provider's reject() supplies a `detail`; the `reason` fallback is unreachable through the public engines */
    return { ok: false, reason: 'engine', engineReason: res.reason, rejected: res.detail ?? res.reason };
  }
  // the version law, word for word `viewQuery`'s: a refresh that landed while
  // the engine was answering makes this a position in a table that no longer
  // exists, so it is refused rather than handed over misdated
  const after = session.sourceVersion(table);
  if (after !== version) return { ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the find was answered — ask again` };
  if (res.position === null) return { ok: true, position: null, matches: res.matches, version, cursor };
  // the row identity is minted EXACTLY as a window mints it — the same
  // function, so the two doors cannot drift (`rowIdOf`)
  const rowId = rowIdOf(key, version, res.row, res.index);
  return { ok: true, position: res.position, rowId, ordinal: res.ordinal, matches: res.matches, version, cursor };
}
