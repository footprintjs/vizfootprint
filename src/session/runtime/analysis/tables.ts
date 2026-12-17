import type { TableOutput } from '../../../analysis/index.js';
import { canNameSlot, mintDerivedTable, mintFilledTable } from '../../../data/index.js';
import type { AggregateDecl } from '../../../def/builtinAnalyses.js';
import { notTheDeclaredTable } from '../../../def/declaredTable.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { judgeSource } from '../../names/decide.js';
import type { GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';
import { dataVersionOf } from '../read/versions.js';
import { gapCodeFor } from './context.js';

/**
 * THE ONE OWNER of the derived-table write: judge the name the act would
 * take, then land its rows in a slot of their own under the act that cut
 * them. The twin of {@link writeColumns}, one level out — and its two callers
 * are the same two, for the same reason: `declareAnalysis` performs the act,
 * `replay` re-performs one the log already records, and a second copy of this
 * rule would agree until the day the judge changed.
 *
 * What the ACT mints, nobody types: the physical slot from the commit id, the
 * KEY from the one group column, and from the key the relation back to the
 * parent (`../../../data/derivedTables.ts`). A record that could name its own
 * relation could name one nobody declared.
 *
 * The rows are never written to the log. They live in the provider this mints
 * and are recomputed on replay from the record — which is the whole reason
 * the parent's data version rides along: a table cut from bytes that have
 * since moved is dropped, not re-cut against rows it never saw
 * (`../../../def/buildDashboard.ts`, the refresh).
 */
export function writeTable(session: LiveSession,
  analysisId: string,
  out: TableOutput,
  decl: AggregateDecl,
  parent: string,
  commitId: string,
  op: 'declareAnalysis' | 'replay',
  analysis: RegisteredAnalysis | undefined = session.analysis(analysisId),
  takenAsAgent = false,
): GapRow | undefined {
  // A DERIVED table may never take a DECLARED table's name — the law
  // `writeColumns` keeps for a column, said one level out. Both lists are
  // asked: `tables` is what resolved a provider, `data` is what the def
  // declared, and a name in either is the map's.
  const declaredTables = [...new Set([...session.runtime.tables, ...Object.keys(session.runtime.def.data)])];
  const exact = session.runtime.tables.includes(out.name) || Object.prototype.hasOwnProperty.call(session.runtime.def.data, out.name) ? out.name : undefined;
  const sourceRefused = judgeSource(analysisId, { kind: 'table', name: out.name, table: out.name }, exact, declaredTables, takenAsAgent);
  if (sourceRefused !== undefined) return session.gapLedger.file(gapCodeFor(session, analysisId, 'invalid', analysis), op, sourceRefused, out.name);
  if (!canNameSlot(commitId)) {
    // the slot grammar's own reserved marker, arriving on a replayed id: two acts'
    // tables could not be told apart in the providers map, so nothing is landed
    return session.gapLedger.file('guard-failed', op, `analysis "${analysisId}" ran at commit "${commitId}", whose id cannot name a table slot — its rows were not landed`, out.name);
  }
  const version = dataVersionOf(session, parent);
  session.runtime.landDerivedTable(
    mintDerivedTable({
      name: out.name,
      commitId,
      of: parent,
      groupBy: decl.groupBy,
      measures: decl.measures,
      ...(decl.where === undefined ? {} : { where: decl.where }),
      ...(version === undefined ? {} : { dataVersion: version }),
    }),
    out.rows,
  );
  return undefined;
}

/**
 * THE OTHER OWNER of a table write: land an act's rows in the DECLARED table
 * the def says this act fills (`../../../def/actFilled.ts`). The twin of
 * {@link writeTable}, and its two callers are the same two, for the same
 * reason — `declareAnalysis` performs the act, `replay` re-performs one the
 * log records.
 *
 * What it does NOT do is the whole difference between the two doors. Nothing
 * is minted: no slot name from a grouping, no key, no relation. The key and
 * the relations are in the def, judged there, and this door could not name
 * one if it wanted to.
 *
 * Three things it does do:
 *
 *  1. the SLOT, from the commit that filled it, so two branches' fills are
 *     two sets of rows (`../../../data/filledTables.ts`) — refused, as the derived
 *     door refuses it, for a replayed id that carries the reserved marker;
 *  2. the ARRIVED COLUMNS against the declaration, through the guard that
 *     already answers this question for a carrier
 *     (`../../../def/declaredTable.ts` · `notTheDeclaredTable`): zero overlap is
 *     not this table, and the rows are not landed;
 *  3. the PARENT'S DATA VERSION on the record, for the aggregate's reason —
 *     a table computed from bytes that have since moved is dropped, not
 *     served under today's name (`../../../def/buildDashboard.ts`, the refresh).
 *
 * The answer's own `name` is IGNORED, deliberately: the def says which table
 * this act fills, and nothing about this table is inferred from what arrives.
 * That is also what lets an analysis written for nobody in particular fill a
 * table it has never heard of.
 */
export function writeFilledTable(session: LiveSession, analysisId: string, out: TableOutput, name: string, parent: string, commitId: string, op: 'declareAnalysis' | 'replay', analysis: RegisteredAnalysis | undefined = session.analysis(analysisId)): GapRow | undefined {
  if (!canNameSlot(commitId)) {
    return session.gapLedger.file('guard-failed', op, `analysis "${analysisId}" ran at commit "${commitId}", whose id cannot name a table slot — its rows were not landed`, name);
  }
  const notThisTable = notTheDeclaredTable(name, session.runtime.def.data[name]!, out.rows);
  if (notThisTable !== undefined) {
    return session.gapLedger.file(gapCodeFor(session, analysisId, 'invalid', analysis), op, `data["${name}"]: ${notThisTable}`, name);
  }
  const version = dataVersionOf(session, parent);
  session.runtime.landFilledTable(mintFilledTable({ name, analysisId, commitId, of: parent, ...(version === undefined ? {} : { dataVersion: version }) }), out.rows);
  return undefined;
}

/**
 * The aggregate declaration an analysis carries, or nothing.
 *
 * WHY a table output lands only with one: the slot, the key, the relation and
 * the replay all come from the RECORD — the group columns and the measures
 * are what a derived table IS. An analysis whose table nobody can write down
 * has no act to belong to, so its rows stay in its own answer, exactly where
 * they have always been.
 */
export function aggregateOf(session: LiveSession, analysis: RegisteredAnalysis): AggregateDecl | undefined {
  return analysis.record?.builtin === 'aggregate' ? analysis.record : undefined;
}
