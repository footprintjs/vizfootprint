import type { AnalysisOutput } from '../../../analysis/index.js';
import type { Row } from '../../../data/index.js';
import { columnsLandedBy } from '../../../def/builtin/columns.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { RunTrace } from '../../../why/types.js';
import type { LiveSession } from '../state.js';
import { noProviderFor } from '../read/engine.js';
import { providerOf, relationsAt } from '../read/providers.js';
import { ownTableOf, type LandedName } from '../../names/rule.js';
import { gapCodeFor } from './context.js';
import type { ActGate } from './contract.js';
import { noKeyBetween } from './placement.js';
import { columnsLanding, namesLanding, type Landing, type LandingRefusal } from './columns.js';
import { cutOf, derivedTableRefusal, filledTableRefusal } from './tables.js';

/** What an act computed and where it would leave it: the run's answer, and the table its declaration cuts or fills. */
export interface Computed {
  readonly analysisId: string;
  readonly analysis: RegisteredAnalysis;
  readonly output: AnalysisOutput;
  readonly trace: RunTrace | undefined;
  /** The table the act read. */
  readonly reads: string;
  readonly takenAsAgent: boolean;
  /** The act cuts a derived table from its own record (`./tables.ts` · `cutOf`). */
  readonly cuts: boolean;
  /** The declared table the definition says the act fills. */
  readonly fills: string | undefined;
}

const NOTHING: Landing = { columns: [], refusals: [] };
const listed = (refusal: LandingRefusal | undefined): readonly LandingRefusal[] => (refusal === undefined ? [] : [refusal]);
/** An act before its run: whose it is, the table it reads, the rows its call brought, and the name rule's word on it. */
export interface Declared extends Pick<Computed, 'analysisId' | 'analysis' | 'reads' | 'takenAsAgent'> {
  readonly given: readonly Row[] | undefined;
  readonly admit: ActGate['admit'];
}

/**
 * IS IT KNOWN NOW THAT THE ACT CANNOT BE, before a row is read and before anything runs? Asked by a session that only
 * judges (`../changes/refusalNow.ts`), so that nobody is asked for a yes to it. An act that may land is never asked
 * this: its run answers ({@link whatLands}), and what is said here is what that would say, in the same order.
 *
 * The table it reads is not here, the name rule keeps a name for another, or not one of the names it would land may
 * land, the default ones of its kind among them. `[]` when one may, and when only the run can tell: a module, a table
 * whose engine does not answer now. A test is an act for its result, whatever becomes of its columns.
 */
export async function nowhereToLand(session: LiveSession, { analysisId, analysis, reads, takenAsAgent, given, admit }: Declared): Promise<readonly LandingRefusal[]> {
  if (given === undefined && providerOf(session, reads) === undefined) {
    return [{ code: gapCodeFor(session, analysisId, 'source', analysis), detail: noProviderFor(reads).rejected, target: analysisId }];
  }
  const { record, kind, def } = analysis;
  if (record === undefined || kind === 'test') return [];
  const notAdmitted = (lands: readonly LandedName[]): readonly LandingRefusal[] | undefined => {
    const admitted = admit(lands);
    return 'refusal' in admitted ? [{ code: 'guard-failed', detail: admitted.refusal, target: analysisId }] : undefined;
  };
  const cut = cutOf(analysis);
  if (cut !== undefined) return notAdmitted([{ kind: 'table', name: cut.name, table: cut.name }]) ?? listed(derivedTableRefusal(session, analysisId, cut.name, analysis, takenAsAgent));
  if (def.produces !== 'columns') return [];
  const table = ownTableOf(record);
  const noKey = noKeyBetween(session, analysisId, { table: reads, ...(given === undefined ? {} : { rows: given, handed: true }) }, table);
  if (noKey !== undefined) return [{ code: gapCodeFor(session, analysisId, 'invalid', analysis), detail: noKey, target: analysisId }];
  const names = columnsLandedBy(record, relationsAt(session));
  const there = await namesLanding(session, { analysisId, out: { table }, analysis, takenAsAgent, reads }, names);
  // a name that its table keeps is not taken from anybody, so the rule is asked of the others, and of all where there is no other
  const taken = there.columns.length === 0 ? names : there.columns;
  return notAdmitted(taken.map((name) => ({ kind: 'column', name, table }))) ?? (there.columns.length === 0 ? there.refusals : []);
}

/**
 * WHAT OF THE ACT LANDS: the columns that are written, and why the rest of what it computed is not. No refusal where there is
 * nothing to land: a statistic, a fit, a geometry, or a table nobody declared a place for is wholly in the answer.
 *
 * Asked after the run and before the commit (`./perform.ts`), because a refusal happens before anything moves
 * (`../../README.md`, law 1), and because the commit names the columns that its record does not.
 *
 * SYNCHRONOUS where the landing table's own columns are on record and every column lands, so such an act's commit is not
 * moved by a tick. Else the engine is asked: a refusal is never given on a remembered list.
 */
export function whatLands(session: LiveSession, computed: Computed): Landing | Promise<Landing> {
  const { analysisId, analysis, output, trace, reads, takenAsAgent, cuts, fills } = computed;
  if (output.as === 'columns') return columnsLanding(session, { analysisId, out: output, trace, analysis, takenAsAgent, reads });
  if (output.as !== 'table') return NOTHING;
  const refused = cuts
    ? derivedTableRefusal(session, analysisId, output.name, analysis, takenAsAgent)
    : fills === undefined
      ? undefined
      : filledTableRefusal(session, analysisId, fills, output.rows, analysis);
  return { columns: [], refusals: listed(refused) };
}

/**
 * MAY NOTHING OF IT LAND? Every refusal when nothing may, `[]` when something may or there is nothing to land.
 *
 * An act that would leave no column and no table behind used to commit all the same: it answered `ok`, and a step stood in
 * the history for something nobody can find. Where only some columns may land, the act happens and each of the others is a
 * gap beside them. An answer that holds no column at all is one more way to land none.
 */
export function nothingLands({ analysisId, output }: Pick<Computed, 'analysisId' | 'output'>, { columns, refusals }: Landing): readonly LandingRefusal[] {
  if (columns.length > 0) return [];
  return output.as === 'columns' && refusals.length === 0 ? [{ code: 'guard-failed', detail: `analysis "${analysisId}" answered with no column, so there is nothing to land`, target: analysisId }] : refusals;
}
