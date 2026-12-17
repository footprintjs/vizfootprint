import type { PredicateClause } from '../../../data/index.js';
import type { NearFold } from '../../nearFold.js';
import type { LinkGraph } from '../../../links/index.js';
import { labelAt } from '../../layers.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import type { ReachingClause, TravelledClause } from '../../types.js';
import type { LiveSession } from '../state.js';
import { type ReachAt, tableReachAt } from '../read/reach.js';
import type { TravelledSets } from './facts.js';
import { extentsHere } from '../read/extent.js';
import { positionKey } from './versions.js';
import { travelOf } from './travel.js';

/** Nothing travels — the shared answer on a dashboard that declares no relation (`travelledSets`). */
export const NO_TRAVEL: TravelledSets = new Map();

/** No near values folded — the shared answer for a landing with no {@link TravelRecord} (`travelledSets`). */
export const NO_NEAR_FOLDS: ReadonlyMap<string, NearFold | ReadRefusal> = new Map();

/**
 * THE ONE PLACE A REACHING CLAUSE IS GIVEN THE NAME OF THE VIEW IT CAME FROM
 * (`ReachingClause.fromLabel`, whose WHY states the law and the order).
 *
 * The reaching list is built in TWO places — `clausesReaching` answers what
 * the GRAPH sends one consumer, and `viewClauses`' no-view branch builds the
 * whole-dashboard truth from every live clause — so both pass through here
 * and neither resolves a label of its own. `clausesReaching` could not do it
 * anyway: it is a pure function of the graph and the fold, and a declared
 * label is a fact about the MAP.
 *
 * The clause objects are already this consumer's own copies (`copyClause`),
 * so stamping the label on a shallow copy adds no second leak.
 */
export function labelledFrom(session: LiveSession, clauses: readonly ReachingClause[]): ReachingClause[] {
  return clauses.map((c) => {
    const label = labelAt(session.runtime.views, c.from); // the ONE resolver of an address and the ONE fallback order (`../../layers.ts` · labelAt)
    // no label = the clause is handed on UNTOUCHED, so a def that declares none answers exactly as it did before the field existed
    return label === undefined ? c : { ...c, fromLabel: label };
  });
}

// ── a clause travels a relation (`../../README.md`, "A clause travels a relation") ──

/**
 * THE LIVE TRAVELLED SETS — source address → what its clause became at each
 * consumer — DERIVED at the cursor from the records of the LIVE commits
 * ({@link travelOf}), so the sets are the cursor's exactly as the clauses
 * are: a seek rebuilds the two commit maps and the link graph
 * (`rebuildFold`), and this reads them. A live source answers from its
 * landing commit (`activeFilterCommits`); a cleared one an edge may still
 * `leave` in force answers from the commit that landed the remembered clause
 * (`ClearedSelection.landedBy`). A commit with no record — a source whose
 * table no relation touches — has no near values, so only a walk can travel.
 *
 * WORKED OUT ONCE PER POSITION: every `clausesFor` reads it (the overview
 * once per chart), so the answer is kept under `../../travelPosition.ts`'s key —
 * every input it depends on, never the moment a selection landed — and the
 * graph's edges are walked once, grouped by source, rather than once per
 * consumer and source.
 */
export function travelledSets(session: LiveSession, graph: LinkGraph): TravelledSets {
  if (session.runtime.relations.length === 0) return NO_TRAVEL; // no relation declared: no edge carries `via` (`currentGraph` writes it from these alone), so nothing travels
  const extents = extentsHere(session); // the rows this position names: its commit's stamp, or every landed row at the head
  const key = positionKey(session, extents);
  if (session.travelMemo?.key === key) return session.travelMemo.sets;
  const bySource = new Map<string, LinkGraph['edges'][number][]>(); // only an edge that carries a relation and reaches can travel (`travelOf`'s own first test)
  for (const e of graph.edges) {
    if (e.via === undefined || e.response === 'none') continue;
    const edges = bySource.get(e.source);
    if (edges === undefined) bySource.set(e.source, [e]);
    else edges.push(e);
  }
  const out = new Map<string, Readonly<Record<string, TravelledClause>>>();
  let reach: ReachAt | undefined;
  const reachAt = (): ReachAt => (reach ??= tableReachAt(session)); // read once, and only if an edge asks
  const take = (from: string, commitId: string, clause: PredicateClause): void => {
    const edges = bySource.get(from);
    if (edges === undefined) return;
    /* v8 ignore next -- an edge that carries `via` leaves a table a relation touches, and every landing there holds a record (`foldTravel`, written by the probe doors and by a replay before any read); a missing one would read as no near values, never a throw */
    const sets = travelOf(session, from, clause, session.travelledByCommit.get(commitId)?.near ?? NO_NEAR_FOLDS, { edges, reach: reachAt, extents });
    if (Object.keys(sets).length > 0) out.set(from, sets);
  };
  for (const [from, commitId] of session.activeFilterCommits) take(from, commitId, session.activeFilters.get(from)!); // the two live maps are written together
  for (const [from, rec] of session.clearedFilters) take(from, rec.landedBy, rec.clause);
  session.travelMemo = { key, sets: out };
  return out;
}
