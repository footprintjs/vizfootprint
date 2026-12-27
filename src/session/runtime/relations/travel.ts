import { relationEdgeId } from '../../../def/relations.js';
import { clauseFields, type NeighbourhoodClause, type PredicateClause } from '../../../data/index.js';
import { nearColumnsOf, relationEnds, sameRelation } from '../../projectedRelations.js';
import { nearAt, type NearFold } from '../../nearFold.js';
import { columnStanding, type ReachRelation, type LinkGraph } from '../../../links/index.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import type { ClauseVia, TravelledClause } from '../../types.js';
import type { LiveSession } from '../state.js';
import type { ReachAt } from '../read/reach.js';
import type { TravelRecord } from './facts.js';
import { tableFor } from '../read/views.js';
import { versionsNow } from './versions.js';
import { nearValues } from './near.js';

/**
 * ONE EDGE'S CROSSING as the two travel strategies see it (`travelBySemiJoin`,
 * `travelByIdentity`): the source's address and table, the consumer's address
 * and table, and the relations the edge carries (`LinkEdge.via`). Cut out of
 * the edge once by `travelOf`, after the gates both arms share, so an arm
 * reads five named facts rather than a `LinkEdge` and two table lookups.
 */
export interface Crossing {
  readonly from: string;
  readonly target: string;
  readonly sourceTable: string;
  readonly table: string;
  readonly via: readonly ReachRelation[];
}

/**
 * THE TRAVEL — what `clause`, landed at `from`, becomes at every consumer it
 * reaches whose table LACKS a column the clause names but is JOINED to the
 * source's by a declared relation ({@link TravelledClause}; `../../README.md`,
 * "A clause travels a relation"). The relation is the permission AND the
 * join — the same law `../../../calculations/bringOver/index.ts` applies to a bring-over.
 *
 * THE STRATEGY IS PER CLAUSE KIND. A point, interval, match or cell clause
 * travels by SEMI-JOIN ({@link travelBySemiJoin}): the engine that holds the
 * source's rows folds it to the relation's near values, and it arrives as a
 * `match` on the far column. A neighbourhood clause travels by IDENTITY
 * ({@link travelByIdentity}): its `ids` are already keys of the far table —
 * the walk recorded them — so it arrives as `far IN ids` with no engine ask.
 * A walk is never semi-joined (the arm says why).
 *
 * The gates both arms share, per edge out of `from` at the cursor: it
 * carries `LinkEdge.via`, reaches (a response other than `none`), renamed
 * NONE of the clause's fields (a `mapping` is the author's aim, and the aim
 * stands hit or miss — `viewClauses`'s own law), and the consumer's table
 * lacks one of the clause's columns by the ONE knowledge every synchronous
 * judge reads (`tableReachAt` · `columnStanding` = `absent`; `undeclared` is
 * ignorance, and ignorance travels nothing). A consumer whose table has
 * every column takes the direct path (no set); one the arm declines keeps
 * the narrowed reading it has today. Never a throw out of a door.
 *
 * A relation joining a table to itself is never on an edge's `via`
 * (`../../../links/reach.ts` · `relationPath`), so a relation here always has one
 * end on the source's table and one on the consumer's (`relationEnds`).
 *
 * SYNCHRONOUS, and read at the cursor every time: the engine's part (the near
 * values, `near`) was folded when the clause landed ({@link foldTravel}) and
 * names no consumer, so nothing here depends on how the session reached this
 * position — a walk and a replay of its log answer alike.
 */
export function travelOf(session: LiveSession,
  from: string,
  clause: PredicateClause,
  near: ReadonlyMap<string, NearFold | ReadRefusal>,
  at: { readonly edges: LinkGraph['edges']; readonly reach: () => ReachAt; readonly extents: Readonly<Record<string, number>> | undefined },
  note?: (sentence: string) => void,
): Record<string, TravelledClause> {
  const sets: Record<string, TravelledClause> = {};
  const sourceTable = tableFor(session, from);
  const fields = clauseFields(clause);
  for (const edge of at.edges) {
    if (edge.source !== from || edge.kind !== clause.kind || edge.via === undefined || edge.response === 'none') continue;
    if (edge.mapping?.some((m) => fields.includes(m.from) && m.to !== m.from) === true) continue; // an aim that was named stands, hit or miss
    const table = tableFor(session, edge.target);
    const reach = at.reach();
    if (!fields.some((f) => columnStanding(table, f, reach) === 'absent')) continue; // the consumer judges the clause itself — the direct path
    const crossing: Crossing = { from, target: edge.target, sourceTable, table, via: edge.via };
    const set = clause.kind === 'neighbourhood' ? travelByIdentity(session, clause, crossing, reach) : travelBySemiJoin(session, clause, crossing, reach, near, at.extents?.[sourceTable], note);
    if (set !== undefined) sets[edge.target] = set;
  }
  return sets;
}

/**
 * THE ENGINE'S PART OF A TRAVEL, asked once when a clause lands: for every
 * near column of every relation the source's table has (`nearColumnsOf`,
 * whatever the graph at this moment), the near values its rows hold under the
 * clause ({@link nearValues}) — ONE ask projecting every near column, split
 * into one fold per column, so the values and the count of every column come
 * from the same scan cut at the same extent. A walk asks nothing:
 * it travels by the ids it recorded. WHY every relation and not only the
 * edges in force now: a later `link` commit may add the edge, and the answer
 * at that position must not depend on whether the clause landed before or
 * after it.
 *
 * OVER EVERY ROW THAT HAS LANDED on a table no commit stamps. On a stamped
 * table (a `growing` source, which only appends) `grow` says how far: the
 * fold is folded up to `to` — the rows the furthest position where the
 * clause is in force names — EXTENDING `prev` rather than starting again,
 * and keeps the count at each of `marks` (`../../nearFold.ts` · `foldGrown`); a
 * read at a position takes the rows that position names (`nearAt`). So the
 * travel at a position is a function of the record and the rows: a row that
 * arrives after the selection landed travels for it from the first position
 * whose extent holds it, and the walk, a seek and a replay of the log agree.
 */
export async function foldTravel(session: LiveSession, from: string, clause: PredicateClause, grow?: { readonly prev?: TravelRecord; readonly to: number; readonly marks: readonly number[] }): Promise<TravelRecord> {
  const at = versionsNow(session);
  const table = tableFor(session, from);
  const columns = clause.kind === 'neighbourhood' ? [] : nearColumnsOf(session.runtime.relations, table);
  if (columns.length === 0) return { at, near: new Map() };
  return { at, near: await nearValues(session, table, clause, columns, grow) };
}

/**
 * THE SEMI-JOIN ARM — a point, interval, match or cell clause. The FIRST
 * relation on the edge whose far column the consumer's table HAS is
 * travelled. Its near column's values were folded when the clause landed
 * ({@link foldTravel}: `evaluate(source, clause, { columns: [near] })`, once
 * per near column, through the same door every read takes) — the rows' near
 * values, deduplicated, are the far column's IN-list; the engine's own
 * `count` rides as `via.rows`. No listed relation end the table has:
 * nothing, and the narrowed reading stands.
 *
 * A REJECTION OR A THROW from the engine leaves that consumer's set absent
 * — the narrowed reading stands, the chip still says "filtered nothing"
 * with its reason unchanged (omit, never deny) — and is said through `note`
 * when the caller gave one (the probe doors file it beside the act, which
 * still lands; a read gives none, since a projection does not spend the
 * ledger).
 */
export function travelBySemiJoin(session: LiveSession,
  clause: PredicateClause,
  x: Crossing,
  reach: ReachAt,
  nearFolds: ReadonlyMap<string, NearFold | ReadRefusal>,
  extent: number | undefined,
  note?: (sentence: string) => void,
): TravelledClause | undefined {
  const relation = x.via.find((r) => columnStanding(x.table, relationEnds(r, x.sourceTable).far, reach) === 'present');
  if (relation === undefined) return undefined; // no listed relation end this table has — the narrowed reading stands
  const { near, far } = relationEnds(relation, x.sourceTable);
  const folded = nearFolds.get(near);
  /* v8 ignore next -- every landing on a table a relation touches holds a fold for each of its near columns (`foldTravel`, written by the probe doors and by a replay), and a relation on `via` is one of them */
  if (folded === undefined) return undefined;
  if ('rejected' in folded) {
    note?.(`the ${clause.kind} on "${x.from}" could not travel ${relationEdgeId(relation.from, relation.to)} to "${x.target}" — ${folded.rejected}`);
    return undefined;
  }
  const here = nearAt(folded, extent); // the rows THIS position names (`../../nearFold.ts`)
  return { clause: { kind: 'match', field: far, values: here.values }, via: viaOf(session, [relation], here.rows) };
}

/**
 * THE IDENTITY ARM — a neighbourhood clause. Its `ids` are ALREADY keys of
 * the far table: the walk was taken over the edge two declared relations
 * make (`../../../def/relations.ts` · `neighbourhoodEndpoints`, law 7) and
 * RECORDED the node keys it reached, so the consumer receives `far IN ids`
 * with NO engine ask — `nearValues` is never called here. The condition is
 * law 7's own reading: the relations FROM the source table on the clause's
 * two endpoint columns both sit on this edge (both point at the consumer's
 * table), and their far column — the consumer's declared key, which is the
 * one column a relation may point at (`judgeTo`) — is on the table's own
 * list. `via.path` names both relations in declaration order; `via.rows`
 * is the recorded set's size — nothing was asked, so there is no count but
 * that.
 *
 * Where the condition fails — an endpoint with no relation onto this table
 * (a third table joined by one end), or a key the rows never carried (an
 * empty landing) — the narrowed reading stands. A walk is NEVER
 * semi-joined: a semi-join would re-derive from today's rows the set the
 * walk recorded, and truncate it to ONE endpoint — a node only ever a
 * target is dropped, and the consumer's clause is no longer a walk, so the
 * nodes lose their seed focus (the finding that made this an arm).
 */
export function travelByIdentity(session: LiveSession, clause: NeighbourhoodClause, x: Crossing, reach: ReachAt): TravelledClause | undefined {
  const path = x.via.filter((r) => r.from.table === x.sourceTable && clause.fields.includes(r.from.column)); // law 7's pair, in declaration order
  if (path.length !== 2) return undefined; // an endpoint with no relation onto this table — the narrowed reading stands
  // both relations point at the consumer's declared key (`../../../def/relations.ts` · `judgeTo`: a relation points at an
  // identity) — path[1]'s far column is provably path[0]'s too, so there is no second column to guard against; the
  // def door owns this question and this arm trusts it, undefended, on purpose
  const far = path[0]!.to.column;
  if (columnStanding(x.table, far, reach) !== 'present') return undefined; // a key the rows never carried — the narrowed reading stands
  return { clause: { kind: 'match', field: far, values: [...clause.ids] }, via: viaOf(session, path, clause.ids.length) };
}

/**
 * The {@link ClauseVia} for a travelled path: the relations, their declared
 * words, the rows. `label` is the declaration's own (`RelationDecl.label`,
 * found end for end — `sameRelation`): the one relation's when the path is
 * one, and for a walk's pair both labels in path order, joined as the path
 * itself is spelled (`, `) — present only when EVERY relation on the path
 * declares one. Never invented, and never half-said: a pair with one label
 * is spelled by its relation ids, which the chip and the Sheet already do.
 */
export function viaOf(session: LiveSession, path: readonly ReachRelation[], rows: number): ClauseVia {
  const labels = path.map((hop) => session.runtime.relations.find((r) => sameRelation(r, hop))?.label);
  const label = labels.every((l) => l !== undefined) ? labels.join(', ') : undefined;
  return { path, ...(label !== undefined ? { label } : {}), rows };
}
