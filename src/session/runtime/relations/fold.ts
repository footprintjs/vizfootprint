import type { CommitRecord } from '../../../log/index.js';
import type { PredicateClause } from '../../../data/index.js';
import { isClearedSelection } from '../../../branches/fold.js';
import { nearColumnsOf } from '../../projectedRelations.js';
import { travelFoldKey } from '../../travelFoldKey.js';
import { extentsInForce, growStep, type SelectionStep } from '../../nearFold.js';
import type { DispatchVerb } from '../../../def/types.js';
import { recordClause } from '../../wire.js';
import { RESERVED_PROBE_FIELDS } from '../../namespaces.js';
import { clearsOf } from '../../../branches/index.js';
import type { LiveSession } from '../state.js';
import type { TravelRecord } from './facts.js';
import { branchPath } from '../navigation/lineage.js';
import { extentHere } from '../read/extent.js';
import { derivedAt, physicalTableOf } from '../read/derived.js';
import { tableReachAt } from '../read/reach.js';
import { holdsView, tableFor } from '../read/views.js';
import { noteTravel, versionsNow } from './versions.js';
import { travelOf, foldTravel } from './travel.js';
import { currentGraph } from '../read/graph.js';

/**
 * FOLD AGAIN WHAT THE ROWS MOVED FROM UNDER: every live commit
 * ({@link travelledSets}'s own two lists) whose record is missing (a replayed
 * selection on a table no relation touches: nothing to ask) or was folded at
 * data versions that have since moved (a re-land through the refresh door,
 * `../../../def/buildDashboard.ts` · `refresh`, which bumps
 * `sources[table].version`) is folded again, now. Called by the
 * doors that can ask an engine — `overview`, the read door `viewClauses`,
 * and every probe door before its own travel ({@link travelFor}) — and never
 * by a synchronous read: `clausesFor` and `why()` serve the record as it
 * stands, which is the window `../../README.md` states. WHY a version stamp and
 * not a registry of open sessions the refresh door would call: the dashboard
 * keeps none (`createSession` returns and forgets), and the version is
 * already the one fact a re-land moves and every read door already reads
 * (`viewClauses` · `version-moved`). Notes nothing: a fold at a read door is
 * a projection, and a projection does not spend the ledger.
 */
export async function retravelStale(session: LiveSession, forAct?: string): Promise<void> {
  const now = versionsNow(session);
  const stale = (commitId: string): boolean => {
    const rec = session.travelledByCommit.get(commitId);
    return rec === undefined || Object.keys(now).some((t) => rec.at[t] !== now[t]);
  };
  const live: (readonly [from: string, commitId: string, clause: PredicateClause])[] = [];
  for (const [from, commitId] of session.activeFilterCommits) live.push([from, commitId, session.activeFilters.get(from)!]); // the two live maps are written together
  for (const [from, rec] of session.clearedFilters) live.push([from, rec.landedBy, rec.clause]);
  for (const [from, commitId, clause] of live) {
    const table = tableFor(session, from);
    const landed = landedRows(session, table);
    if (landed === undefined) {
      if (stale(commitId)) noteTravel(session, commitId, await foldTravel(session, from, clause));
      continue;
    }
    // a stamped source only appends: extend the fold, or fold it again (`../../nearFold.ts` · `growStep`). An act's door
    // reads for the commit it is about to land — the head, stamped with every landed row — not for the cursor it stands
    // on; the selection its own view holds is not read there (the act replaces it), so it is not folded that far
    if (from === forAct) continue;
    const rec = session.travelledByCommit.get(commitId);
    const step = growStep(rec, now, forAct !== undefined ? landed : (extentHere(session, table) ?? landed));
    if (step.kind === 'skip') continue;
    const marks = [...stampsSince(session, commitId, table), ...step.marks];
    noteTravel(session, commitId, await foldTravel(session, from, clause, { ...(step.kind === 'extend' ? { prev: rec } : {}), to: step.to, marks }));
  }
}

/** How many rows `table`'s stamped source has landed (the stamp a commit made now would carry), or `undefined` for a table no commit stamps. */
export function landedRows(session: LiveSession, table: string): number | undefined {
  return session.log.stampExtents?.()?.[table];
}

/** The extents stamped on the cursor's own lineage from `landing` on: the positions there a fold extended at the cursor keeps a count for. */
export function stampsSince(session: LiveSession, landing: string, table: string): number[] {
  const path = branchPath(session, session._cursor);
  const from = path.findIndex((r) => r.id === landing);
  const out = new Set<number>();
  for (const r of path.slice(Math.max(from, 0))) {
    const e = r.extents?.[table];
    if (e !== undefined) out.add(e);
  }
  return [...out];
}

/** One record's effect on the selection its view holds, read exactly as {@link rebuildFold} reads it (`../../nearFold.ts` · `extentsInForce`). */
export function selectionStepOf(session: LiveSession, rec: CommitRecord): readonly SelectionStep[] {
  // an undo or a clear that makes room is quiet: it remembers nothing (`dropSelection`'s rule)
  const kind = rec.cause.revertOf !== undefined || rec.cause.replacedBy !== undefined ? 'quiet' : 'clear';
  const cleared = clearsOf(rec);
  if (cleared.length > 0) return cleared.map((c) => ({ view: c.viewId, kind }));
  if (!holdsView(session, rec.viewId) || RESERVED_PROBE_FIELDS.has(rec.field)) return [];
  if (!isClearedSelection(rec)) return [{ view: rec.viewId, kind: 'land' }];
  return [{ view: rec.viewId, kind }];
}

/**
 * A REPLAY FOLDS WHAT THE WALK FOLDED: every selection the log landed on a
 * table a relation touches gets its {@link TravelRecord}, read at its own
 * commit, exactly as the probe door wrote one when the walk landed it — so a
 * seek after an import reads what a seek on the walk reads, with no engine
 * in the room. A clear, an inert commit and a source no relation touches
 * have nothing to ask and are passed over. Notes nothing: a replay re-reads,
 * it does not act.
 *
 * ONE FORWARD PASS, never a seek per landing (a seek rebuilds the whole
 * fold, so a log of N brushes cost N folds of up to N records): every input
 * of the fold is the record's own — its clause (`recordClause`, the lift the
 * fold reads) — except the columns at that commit, which `ask` reads at the
 * cursor; the rows are every landed row (a position reads its own, `nearAt`). So the cursor alone is moved
 * to each landing and the fold maps are not rebuilt; the caller restores
 * the head and its fold (`withPublication`'s `restoreHead`).
 */
export async function foldEveryLanding(session: LiveSession, records: readonly CommitRecord[]): Promise<void> {
  const landed = session.log.stampExtents?.();
  // on a stamped source, how far each landing is read: the extents of the positions where it is in force
  const inForce = landed === undefined ? undefined : extentsInForce(records, (rec) => selectionStepOf(session, rec), (view) => tableFor(session, view));
  // the folds of THIS pass by their inputs (`travelFoldKey`): at most one per landing, and dropped when the pass returns
  const folded = new Map<string, TravelRecord>();
  for (const rec of records) {
    if (!holdsView(session, rec.viewId) || RESERVED_PROBE_FIELDS.has(rec.field) || isClearedSelection(rec)) continue; // `rebuildFold`'s own test of a landing
    const table = tableFor(session, rec.viewId);
    if (nearColumnsOf(session.runtime.relations, table).length === 0) continue;
    session._cursor = rec.id;
    const rows = landed?.[table];
    const where = rows === undefined ? undefined : inForce!.get(rec.id)!;
    const marks = where === undefined ? [] : [...where.extents];
    // up to the last position where it is in force — every landed row when one of them names none (an older log's commit)
    const grow = where === undefined ? undefined : { to: where.unstamped ? rows! : Math.max(...marks), marks };
    const clause = recordClause(rec);
    const key = travelFoldKey({ table, physical: physicalTableOf(session, table), slots: [...derivedAt(session, table)].map(([name, d]) => [name, d.physical] as const), clause, grow, versions: versionsNow(session) });
    const travel = folded.get(key) ?? (await foldTravel(session, rec.viewId, clause, grow));
    folded.set(key, travel);
    noteTravel(session, rec.id, travel);
  }
}

/**
 * The probe doors' one travel step, BEFORE the commit is written: fold again
 * whatever the rows moved from under, then travel THIS clause — so the
 * log's cursor and the sets move together, and `clausesFor` is right the
 * moment the act's promise resolves. A refusal is filed beside the act,
 * which still lands (`needs-backend-data`, the door's own code for an engine
 * that would not answer), never returned as the act's rejection: what could
 * not travel is one consumer's reading, not the gesture.
 */
export async function travelFor(session: LiveSession, viewId: string, clause: PredicateClause, verb: DispatchVerb): Promise<{ readonly clause: PredicateClause; readonly travel: TravelRecord }> {
  await retravelStale(session, viewId); // the act lands on `viewId`
  const landed = landedRows(session, tableFor(session, viewId)); // the extent the commit this act lands will be stamped with
  const travel = await foldTravel(session, viewId, clause, landed === undefined ? undefined : { to: landed, marks: [] });
  travelOf(session, viewId, clause, travel.near, { edges: currentGraph(session).edges, reach: () => tableReachAt(session), extents: undefined }, (sentence) => { // only the refusals are read here; the commit this act lands is the head
    session.gapLedger.file('needs-backend-data', verb, sentence, viewId);
  });
  return { clause, travel };
}
