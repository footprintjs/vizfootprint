import type { RowCountReads } from '../../rowCount.js';
import type { KeepsPort } from '../../selectionKeeps.js';
import type { LiveSession } from '../state.js';
import { effectiveColumnsOf } from './columns.js';
import { tableFor } from './views.js';
import { positionKey } from '../relations/versions.js';
import { selectedCount } from './counts.js';

export function countReads(session: LiveSession): RowCountReads {
  return {
    key: () => positionKey(session),
    clausesFor: (viewId) => session.clausesFor(viewId),
    columnsOf: (table) => effectiveColumnsOf(session, table),
    reach: (viewId, columnsOf) => session.viewClauses({ viewId }, columnsOf),
    count: (reach) => session.ask(reach.table, reach.provider, reach.filters, { mode: 'count' }),
    versionOf: (table) => session.sourceVersion(table),
    hostTables: () => session.runtime.hostTables,
    judged: (reach) => session.position.unreadBy(reach.table, reach.clauses).length === 0,
  };
}

export function keepsPort(session: LiveSession): KeepsPort {
  return {
    tableOf: (viewId) => tableFor(session, viewId),
    unread: (table) => session.position.unreadBy(table, [])[0]?.reason,
    count: (table, clauses) => selectedCount(session, table, clauses),
  };
}
