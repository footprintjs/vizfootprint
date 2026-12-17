import type { DataProvider } from '../../../data/index.js';
import type { RelationEdge } from '../../../def/types.js';
import { tablesInfoOf } from '../../tablesInfo.js';
import type { TableInfo } from '../../types.js';
import type { LiveSession } from '../state.js';
import { derivedTablesAt, filledTablesAt, physicalTableOf } from './derived.js';

/** The provider a table NAME reads from at the cursor. Nothing else in this session asks the runtime for a provider by name. */
export function providerOf(session: LiveSession, table: string, at?: string): DataProvider | undefined {
  return session.runtime.providerFor(physicalTableOf(session, table, at));
}

/**
 * Every table name readable at the cursor: the declared ones, then the
 * derived ones visible on this branch. THE list every door judges a table
 * name against — `runtime.tables` is the MAP's list and does not move, which
 * is exactly why it cannot be the one a walker is answered from.
 */
export function tablesAt(session: LiveSession): readonly string[] {
  const derived = derivedTablesAt(session);
  return derived.size === 0 ? session.runtime.tables : [...session.runtime.tables, ...derived.keys()];
}

/** Every table visible at the cursor as the def and the acts state it — the Sources rows (`../../tablesInfo.ts`), branch-scoped. */
export function effectiveTablesOf(session: LiveSession): readonly TableInfo[] {
  const read = session.position.tablesTheDashboardReads();
  return tablesInfoOf(session.runtime, [...derivedTablesAt(session).values()], [...filledTablesAt(session).values()])
    .map((t) => (session.runtime.sources[t.name] !== undefined && !read.has(t.name) ? { ...t, unread: true as const } : t));
}

/**
 * The edges between tables at the cursor: the declared ones, then the edge
 * each visible derived table MINTED back to its parent.
 *
 * WHY they are not pushed into `runtime.relations`: the declared list is the
 * MAP's, resolved and frozen once at build, and it is shared by every session
 * on this dashboard. A minted edge belongs to ONE act on ONE branch — writing
 * it into the map would make it true for a walker who never made it.
 */
export function relationsAt(session: LiveSession): readonly RelationEdge[] {
  const derived = derivedTablesAt(session);
  if (derived.size === 0) return session.runtime.relations;
  const minted: RelationEdge[] = [];
  for (const table of derived.values()) {
    const { relation } = table;
    if (relation !== undefined) minted.push(relation);
  }
  return [...session.runtime.relations, ...minted];
}

/** The row key a table NAME carries at the cursor: the def's declared key, or the key an act MINTED from its one group column. */
export function keyOf(session: LiveSession, table: string): string | undefined {
  const derived = derivedTablesAt(session).get(table);
  return derived === undefined ? session.runtime.def.data[table]!.key : derived.key;
}
