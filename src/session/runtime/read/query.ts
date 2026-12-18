import { settleViewQuery } from '../../viewQueryOrigin.js';
import { rowIdOf } from '../../rowIdentity.js';
import type { RowsStanding } from '../../savedRows.js';
import { narrowerExtent } from '../../positionRows.js';
import { isRejection, type PredicateClause, type SortSpec } from '../../../data/index.js';
import { unmappedColumnWords } from '../../../links/index.js';
import { mappingsInto, narrowToJudgeable } from '../../clausesReaching.js';
import { copyClause } from '../../wire.js';
import type { ViewReach, ViewReachRefused } from '../../viewReadTypes.js';
import type { ReachingClause, ViewQuery, ViewQueryResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { VIEW_QUERY_DEFAULT_LIMIT } from './limits.js';
import { extentHere } from './extent.js';
import { providerOf, keyOf } from './providers.js';
import { columnsOf, effectiveColumnsOf } from './columns.js';
import { sessionPlace, holdsView, tableFor, frameOf } from './views.js';
import { clauseReaches } from './selections.js';
import { labelledFrom } from '../relations/resolve.js';
import { retravelStale } from '../relations/fold.js';
import { currentGraph } from './graph.js';

/**
 * WHOSE EYES, RESOLVED ONCE — the reaching clauses and everything a read
 * needs to be ABOUT them: which table, through which provider, at which
 * version, under which filters, identified by which key.
 *
 * WHY it is one helper and not two copies (R3): `viewQuery` and `findInView`
 * are two questions about the SAME view, and a find that saw one row more
 * than the window would send a person to a row that is not on their screen.
 * Table resolution, the layer/table mismatch, the sort gate and the clause
 * list are therefore answered here, in this order, and each door adds only
 * its own question on top.
 *
 * The refusal it returns is a `ViewQueryResult`'s — every word of it is in
 * `FindInViewResult`'s vocabulary too, so a find can hand it straight back.
 */
export async function viewClauses(session: LiveSession, query: { readonly table?: string; readonly viewId?: string | null; readonly sort?: readonly SortSpec[] }, columnsOf = (table: string) => effectiveColumnsOf(session, table)): Promise<ViewReach | ViewReachRefused> {
  // a layer address defaults to the layer's own table — the window a layer draws is a window on what it reads.
  // `viewId: null` names no consumer at all, so it defaults the table the same way an absent one does.
  const table = query.table ?? (query.viewId === undefined || query.viewId === null ? session.defaultTable : tableFor(session, query.viewId));
  // AT THE CURSOR, not in the def: a derived table is readable on the branch
  // whose act cut it and nowhere else, so seeking past that act makes the name
  // stop being a table — and the sentence has to say the tables HERE, or a
  // reader is sent to look for a declaration that never existed.
  const here = session.tablesAt();
  if (!here.includes(table)) return { ok: false, reason: 'unknown-table', rejected: `no table "${table}" here — the tables at this point are ${here.join(', ')}` };
  if (query.viewId !== undefined && query.viewId !== null && !holdsView(session, query.viewId)) return { ok: false, reason: 'unknown-view', rejected: `no declared view "${query.viewId}" — the views are ${[...session.runtime.views.keys()].join(', ')}` };
  // a FRAME reads no rows itself (`LinkView.frame`, ../../../def/README.md law 6a): a window asked at its bare address would be
  // served over the DEFAULT table — rows the frame never draws — so it is refused by name, with the addresses that read,
  // in the emission door's own words (`probeGuard`): the map decides once, and both doors say the same sentence.
  const frame = query.viewId === undefined || query.viewId === null ? undefined : frameOf(session, query.viewId);
  if (frame !== undefined) return { ok: false, reason: 'frame', rejected: `view "${query.viewId}" reads only through its layers — a window is read under one of them: ${frame.join(', ')}` };
  // an address and a table that disagree are two answers to one question: a layer is gated on ITS table (../../../def/README.md, "Layers"), so serving the
  // other table's rows under the layer's address would be a second resolver of the address — refused by name instead, saying which two tables disagree
  const place = query.viewId === undefined || query.viewId === null ? undefined : sessionPlace(session, query.viewId);
  if (place?.layer !== undefined && query.table !== undefined && query.table !== place.layer.table) {
    return { ok: false, reason: 'table-mismatch', rejected: `layer "${query.viewId}" reads table "${place.layer.table}", not "${query.table}" — ask for its window without a table, or ask table "${query.table}" without the layer` };
  }
  const provider = providerOf(session, table);
  // the version is read in the SAME instant as the provider, and checked again after the rows: a refresh landing anywhere in between is a moved version, never a misdated window
  const version = session.sourceVersion(table);
  /* v8 ignore next -- every declared table resolves a provider (the def validator refuses an unknown engine; the stubs are providers too) */
  if (!provider) return { ok: false, reason: 'engine', rejected: `no provider for table "${table}"` };
  const sorted = query.sort !== undefined && query.sort.length > 0;
  if (sorted && provider.capabilities.canSort !== true) return { ok: false, reason: 'unsupported-sort', rejected: `the ${provider.engine} engine cannot sort. Ask for this window without a sort` };
  // a travelled set the rows moved from under is folded again here, where an engine can be asked, before the
  // consumer's clauses are read (`retravelStale`) — a window never judges a set folded over rows that are gone
  await retravelStale(session);
  // whose eyes: a view sees what reaches it; no view = the whole-dashboard truth, every live clause filtering
  // (what selectedRowCount counts); an EXPLICIT null = nobody's clause — the table as it stands, which is what
  // a fixed axis is folded from (`ChannelResolution.basis: 'table'`).
  const clauses: ReachingClause[] =
    query.viewId === null
      ? []
      : query.viewId === undefined
        ? // the SAME filler as the per-view branch (`labelledFrom`) — the whole-dashboard truth names its views the way a person knows them too
          labelledFrom(session, [...session.activeFilters].filter(([from]) => clauseReaches(session, from, table)).map(([from, clause]) => ({ from, clause: copyClause(clause), response: 'filter' as const })))
        : [...session.clausesFor(query.viewId)];
  // LAW 2 AT THE READ DOOR, from the ONE owner (`../../clausesReaching.ts`): a
  // clause this table cannot judge filtered nothing, and is REPORTED with its
  // reason rather than dropped (law 3 — `ReachingClause.narrowed`). It is
  // applied here and not in `clausesFor`, because `clausesFor` answers what
  // the GRAPH sends (a pure function of the graph and the fold) while
  // judgeability is a fact about the TABLE that only an engine can state.
  // Both read doors take it from here, so a window and a find can never
  // disagree about which clauses shaped the rows they answered with.
  const columns = await columnsOf(table); // the overview's counts read it once per table and version (`../../rowCount.ts`)
  // Preserve a capacity refusal even when this was a schema lookup for implicit columns.
  if ('rejected' in columns && columns.rejection?.reason === 'backend-busy') {
    return { ok: false, reason: 'engine', engineReason: columns.rejection.reason, rejected: columns.rejected };
  }
  // an engine that could not DESCRIBE the table proves nothing about what it
  // lacks: nothing is narrowed on that ignorance, and the door below refuses
  // the read by name instead.
  const judged = 'rejected' in columns ? clauses : narrowToJudgeable(clauses, table, new Set(columns.map((c) => c.name)));
  // AN AIM THAT MISSED IS NOT AN ACCIDENT: a clause narrowed on a column an
  // edge's MAPPING named by hand (`ReachingClause.mappedFields`) is an author
  // error — the def door already refuses this by name wherever the target's
  // columns are declared (`../../../links/validate.ts`), but a mapping onto a
  // column only known once the table is BUILT (no static `columns`, an
  // act-minted table) is not knowable there, and used to refuse the whole
  // window until this packet started narrowing every miss alike. Restoring
  // the refusal HERE (and only here — `clausesOn`'s narrowing stays
  // universal, since it is what stops one bad edge from taking down
  // `overview`/`selectedRows` on every unrelated table) keeps that promise
  // for the one read the broken edge actually targets.
  for (const c of judged) {
    if (c.narrowed === undefined) continue;
    const column = c.narrowed.column; // captured outside the closure below, so no clause reads `c.narrowed!` twice to satisfy it
    const bad = c.mappedFields?.find((m) => m.to === column);
    if (bad === undefined) continue; // narrowed, but unaimed — law 2/3's ordinary narrowing stands
    // the ONE sentence a mapped miss is refused in, whichever door catches it (`../../../links/reach.ts`)
    return { ok: false, reason: 'engine', engineReason: 'unknown-column', rejected: unmappedColumnWords(c.from, table, bad) };
  }
  const filters = judged.filter((c) => c.response === 'filter' && c.narrowed === undefined).map((c) => c.clause);
  const key = keyOf(session, table); // the table is readable here: it has a def row or an act's minted key
  return { ok: true, table, provider, version, sorted, columns, clauses: judged, filters, ...(key !== undefined ? { key } : {}) };
}

export async function viewQuery(session: LiveSession, query: ViewQuery = {}): Promise<ViewQueryResult> {
  return settleViewQuery(session, query, windowOf(session, query, []));
}

/**
 * THE ONE WINDOW READ: `viewQuery`'s whole path — whose eyes, the version read
 * beside the rows and checked after them, the ids a window names rows by, and
 * what it could not judge — with `also` ANDed onto the clauses that reach.
 * `viewQuery` asks it with none; `savedRows` with a saved picture's own
 * conditions. Both use this same window reader.
 */
export async function windowOf(session: LiveSession, query: ViewQuery, also: readonly PredicateClause[], stood?: RowsStanding): Promise<ViewQueryResult> {
  const reach = await session.viewClauses(query);
  if (!reach.ok) return reach;
  const { table, provider, version, sorted, clauses, key } = reach;
  const filters = [...reach.filters, ...also];
  let columns = query.columns;
  if (columns === undefined) {
    // the SAME reading the clauses were judged against (`ViewReach.columns`) — never a second one
    if ('rejected' in reach.columns) return { ok: false, reason: 'no-columns', rejected: reach.columns.rejected };
    columns = reach.columns.map((c) => c.name);
  }
  if (key !== undefined && !columns.includes(key)) columns = [...columns, key]; // identity rides every window
  const cursor = session._cursor;
  // a moment's read (`stood`): the rows picked for nobody are the rows its commit stood on; a view's window counts what
  // it draws of them now — the rows both then and at the cursor (an extent is a prefix, so the narrower one is both)
  const extent = stood === undefined ? undefined : query.viewId === null ? stood.extent : narrowerExtent(stood.extent, extentHere(session, table));
  const res = await session.ask(table, provider, filters, {
    ...(stood !== undefined ? { extent } : {}),
    mode: 'rows',
    columns,
    indices: true,
    offset: query.offset ?? 0,
    limit: query.limit ?? VIEW_QUERY_DEFAULT_LIMIT,
    ...(sorted ? { sort: query.sort } : {}),
  });
  if (isRejection(res)) {
    /* v8 ignore next -- every provider's reject() supplies a `detail`; the `reason` fallback is unreachable through the public engines */
    let rejected = res.detail ?? res.reason;
    // a column a link's mapping invented is the link's doing — say so, or the person cannot find it (judged against the table's own columns, never the projection)
    if (res.reason === 'unknown-column') {
      const own = await columnsOf(session, table);
      // by the names a link's mapping speaks: a derived column's store slot is
      // spelled by its act, and a mapping never names it that way
      const spelling = session.runtime.derived.logicalByPhysical(table);
      /* v8 ignore next -- the engine just named a column it lacks, so it can list the ones it has; the rejected arm keeps the type honest */
      const has = new Set('rejected' in own ? [] : own.map((c) => spelling.get(c.name) ?? c.name));
      // `viewId: null` names no consumer, so no mapping reaches it and nothing was invented on its behalf
      const invented = mappingsInto(currentGraph(session), query.viewId ?? undefined).filter((m) => !has.has(m.to));
      if (invented.length > 0) rejected += ` — ${invented.map((m) => `the link from ${m.from} maps ${m.field} → ${m.to}`).join('; ')}`;
    }
    return { ok: false, reason: 'engine', engineReason: res.reason, rejected };
  }
  const after = session.sourceVersion(table);
  if (after !== version) return { ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the window was read — ask again` };
  /* v8 ignore next -- rows mode always sets `rows` on the memory engine, the only engine that answers today */
  const rows = res.rows ?? [];
  /* v8 ignore next -- `indices: true` always sets `indices` on the memory engine, the only engine that answers today */
  const indices = res.indices ?? [];
  const rowIds = rows.map((row, i) => rowIdOf(key, version, row, indices[i]));
  // behind the head over replaced data these are today's rows: said, never hidden — about the CURSOR, so a moment's
  // read (judged at its own commit before it was asked) never carries it
  const unread = stood !== undefined ? [] : session.position.unreadBy(table, clauses);
  /* v8 ignore next -- an offset is always sent, so `start` is always answered */
  return { ok: true, columns, rows, rowIds, positional: key === undefined, ...(key !== undefined ? { key } : {}), count: res.count, start: res.start ?? 0, version, cursor, clauses, ...(unread.length > 0 ? { notJudged: unread } : {}) };
}
