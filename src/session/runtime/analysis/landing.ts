import type { AnalysisOutput } from '../../../analysis/index.js';
import type { Row } from '../../../data/index.js';
import { columnsLandedBy } from '../../../def/builtin/columns.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { RunTrace } from '../../../why/types.js';
import type { LiveSession } from '../state.js';
import { declaredColumnsOf, ownColumnsOf } from '../read/columns.js';
import { noProviderFor } from '../read/engine.js';
import { providerOf, relationsAt } from '../read/providers.js';
import { ownTableOf, type LandedName } from '../../names/rule.js';
import { gapCodeFor } from './context.js';
import type { ActGate } from './contract.js';
import { noKeyBetween } from './placement.js';
import { namesToLand, noColumnLands, noNameLands, type ColumnsLanding, type LandingRefusal } from './columns.js';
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

const listed = (refusal: LandingRefusal | undefined): readonly LandingRefusal[] => (refusal === undefined ? [] : [refusal]);
type Refusals = readonly LandingRefusal[] | Promise<readonly LandingRefusal[]>;

/** `judge` on the columns that are the table's own: the ones on record, at once, where it has nothing to say of them. */
function onItsOwnColumns(session: LiveSession, table: string, judge: (own: ReadonlySet<string> | { readonly rejected: string }) => readonly LandingRefusal[]): Refusals {
  const known = ownColumnsOf(session, table);
  if (known !== undefined && judge(known).length === 0) return [];
  return declaredColumnsOf(session, table).then(judge);
}

/** An act before its run: whose it is, the table it reads, the rows its call brought, and the name rule's word on it. */
export interface Declared extends Pick<Computed, 'analysisId' | 'analysis' | 'reads' | 'takenAsAgent'> {
  readonly given: readonly Row[] | undefined;
  readonly admit: ActGate['admit'];
}

/**
 * IS IT KNOWN NOW THAT THE ACT CANNOT BE, before a row is read and before anything runs? Asked by a session that only
 * judges (`../changes/refusalNow.ts`), so that nobody is asked for a yes to it. An act that may land is never asked
 * this: its run answers ({@link nothingLands}), and what is said here is what that would say, in the same order.
 *
 * The table it reads is not here, the name rule keeps a name for another, or not one of the names it would land may
 * land, the default ones of its kind among them. `[]` when one may, and when only the run can tell: a module, a table
 * whose engine does not answer now. A test is an act for its result, whatever becomes of its columns.
 */
export function nowhereToLand(session: LiveSession, { analysisId, analysis, reads, takenAsAgent, given, admit }: Declared): Refusals {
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
  const landing = { analysisId, out: { table }, analysis, takenAsAgent, reads };
  // a name that its table keeps is not taken from anybody, so the rule is asked of the others, and of all where there is no other
  const mayLand = namesToLand(session, landing, names);
  const taken = mayLand.length === 0 ? names : mayLand;
  return notAdmitted(taken.map((name) => ({ kind: 'column', name, table }))) ?? onItsOwnColumns(session, table, (own) => noNameLands(session, landing, names, own));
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
export function nothingLands(session: LiveSession, computed: Computed): Refusals {
  const { analysisId, analysis, output, trace, reads, takenAsAgent, cuts, fills } = computed;
  if (output.as === 'columns') {
    const landing: ColumnsLanding = { analysisId, out: output, trace, analysis, takenAsAgent, reads };
    return onItsOwnColumns(session, output.table, (own) => noColumnLands(session, landing, own));
  }
  if (output.as !== 'table') return [];
  const refused = cuts
    ? derivedTableRefusal(session, analysisId, output.name, analysis, takenAsAgent)
    : fills === undefined
      ? undefined
      : filledTableRefusal(session, analysisId, fills, output.rows, analysis);
  return listed(refused);
}
