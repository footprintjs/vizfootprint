import type { AnalysisOutput } from '../../../analysis/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { RuntimeSnapshot } from 'footprintjs';
import type { LiveSession } from '../state.js';
import { declaredColumnsOf, ownColumnsOf } from '../read/columns.js';
import { noColumnLands, type ColumnsLanding, type LandingRefusal } from './columns.js';
import { derivedTableRefusal, filledTableRefusal } from './tables.js';

/** What an act computed and where it would leave it: the run's answer, and the table its declaration cuts or fills. */
export interface Computed {
  readonly analysisId: string;
  readonly analysis: RegisteredAnalysis;
  readonly output: AnalysisOutput;
  readonly snapshot: RuntimeSnapshot | undefined;
  /** The table the act read. */
  readonly reads: string;
  readonly takenAsAgent: boolean;
  /** The act cuts a derived table from its own record (`./tables.ts` · `aggregateOf`). */
  readonly cuts: boolean;
  /** The declared table the definition says the act fills. */
  readonly fills: string | undefined;
}

/**
 * MAY NOTHING THE ACT COMPUTED LAND? Every refusal when nothing may, `[]` when something
 * may or when there is nothing to land: a statistic, a fit, a geometry, or a table nobody
 * declared a place for is wholly in the answer.
 *
 * Asked after the run and before the commit (`./perform.ts`), because a refusal happens
 * before anything moves (`../../README.md`, law 1). An act that would leave no column and
 * no table behind used to commit all the same: it answered `ok`, and a step stood in the
 * history for something nobody can find. The judges are the writers' own, and the writers
 * ask them again: where only some columns may land, the act happens and each of the others
 * is a gap beside them.
 *
 * SYNCHRONOUS where the landing table's own columns are on record and one may land, so
 * such an act's commit is not moved by a tick. Where they are not, and before an act is
 * refused, its engine is asked: a refusal is never given on a remembered list.
 */
export function nothingLands(session: LiveSession, computed: Computed): readonly LandingRefusal[] | Promise<readonly LandingRefusal[]> {
  const { analysisId, analysis, output, snapshot, reads, takenAsAgent, cuts, fills } = computed;
  if (output.as === 'columns') {
    const landing: ColumnsLanding = { analysisId, out: output, snapshot, analysis, takenAsAgent, reads };
    const known = ownColumnsOf(session, output.table);
    if (known !== undefined && noColumnLands(session, landing, known).length === 0) return [];
    return declaredColumnsOf(session, output.table).then((own) => noColumnLands(session, landing, own));
  }
  if (output.as !== 'table') return [];
  const refused = cuts
    ? derivedTableRefusal(session, analysisId, output.name, analysis, takenAsAgent)
    : fills === undefined
      ? undefined
      : filledTableRefusal(session, analysisId, fills, output.rows, analysis);
  return refused === undefined ? [] : [refused];
}
