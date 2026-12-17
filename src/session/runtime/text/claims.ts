import { recordById } from '../../../log/log.js';
import type { ClaimCheck } from '../../../prose/index.js';
import { citingSubjectsAt, claimSubjectsAt, filterTravelsTo, type ClaimPort } from '../../claims/index.js';
import type { LiveSession } from '../state.js';
import { clausesAtTip, selectionsAtTip } from '../navigation/compare.js';
import { relationsAt } from '../read/providers.js';
import { tableFor } from '../read/views.js';
import { judgeableOn } from '../read/selections.js';
import { selectedCount } from '../read/counts.js';

/** No slot at the cursor carries a claim: nothing checked, every ref served as stored. */
export const NO_CHECKS: ReadonlyMap<string, readonly ClaimCheck[]> = new Map();

/**
 * The CHECK of every ref of every slot at the cursor whose record carries a
 * claim, keyed by `claimKey(subject, slot)` — derived here, at a read, never
 * stored (`../../claims/README.md`). Reads counts at the cited positions; never
 * moves the cursor and lands nothing. No ref at the cursor = an empty map
 * and no work. A record without a claim is served as it always was unless a
 * ref names something the session no longer holds — a lookup per ref, no
 * fold and no lineage (`../../claims/checkClaims.ts` · `held`).
 */
export async function claimChecksHere(session: LiveSession): Promise<ReadonlyMap<string, readonly ClaimCheck[]>> {
  const citing = citingSubjectsAt(session.activeProse);
  const subjects = claimSubjectsAt(session.log.records, session._cursor, session.activeProse);
  if (citing.length === 0 && subjects.length === 0) return NO_CHECKS;
  const port = claimPort(session);
  const broken = session.claimChecker.held(citing, port);
  if (subjects.length === 0) return broken;
  const claimed = await session.claimChecker.check(subjects, port);
  return broken.size === 0 ? claimed : new Map([...broken, ...claimed]);
}

/** What the claim reader may ask of this session: facts of the record and one count, nothing that moves or lands. */
export function claimPort(session: LiveSession): ClaimPort {
  return {
    defaultTable: session.defaultTable,
    tables: session.runtime.tables,
    commit: (id) => recordById(session.log, id as string), // the log's own index: a stored id that is not a string is simply not a key
    bookmark: (id) => session.runtime.bookmarks.list.find((b) => b.id === id)?.commitId,
    savedHeld: (id) => session.runtime.saved.list.some((p) => p.id === id),
    tableNow: (table) => {
      // a name no table has: not declared, and no act cut one on any branch
      if (!session.runtime.tables.includes(table) && !session.runtime.derivedTables.all().some((t) => t.name === table)) return undefined;
      return {
        ...session.position.tableDataOf(table),
        // an aggregate's table is not declared; an act-filled one is declared with `filledBy`
        computed: !session.runtime.tables.includes(table) || session.runtime.def.data[table]?.filledBy !== undefined,
        derivedColumns: new Set(session.runtime.derived.forTable(table).map((c) => c.name)),
      };
    },
    clausesAt: (id, table) => clausesAtTip(session, id, table),
    // every selection in force there, a layer's on another table too: a relation can carry it to this table
    relationFilterAt: (id, table) =>
      filterTravelsTo(table, selectionsAtTip(session, id).map(({ viewId, clause }) => ({ table: tableFor(session, viewId), clause })), relationsAt(session), (t, c) => judgeableOn(session, t, [...c])),
    judgeable: (table, clauses) => judgeableOn(session, table, [...clauses]),
    count: (table, clauses, extent) => selectedCount(session, table, clauses, extent),
  };
}
