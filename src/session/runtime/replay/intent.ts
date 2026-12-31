import { changed } from '../../../def/changeSignal.js';
import type { CommitRecord } from '../../../log/index.js';
import type { TableCut } from '../../../def/builtin/kind.js';
import { tableFilledBy } from '../../../def/filledBy.js';
import { fromRecord } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { messageOf } from '../../gapLedger.js';
import { analysisActOf } from '../../namespaces.js';
import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import type { GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from '../analysis/context.js';
import { cutOf } from '../analysis/tables.js';
import type { CutTables } from './cutTables.js';

/** One refusal shape for every arm of {@link replay}'s judge — filed, then handed back. */
export function replayRefusal(session: LiveSession, detail: string): { ok: false; gap: GapRow } {
  const gap = session.gapLedger.file('guard-failed', 'replay', detail);
  // Admission failed before the replay publication could open.
  changed(session);
  return { ok: false, gap };
}

/** An act to perform again: the analysis it ran, the table it read, and the table it cut. */
export interface ToPerform {
  readonly table: string;
  readonly analysis: RegisteredAnalysis;
  readonly cut?: TableCut;
}

/**
 * What a {@link replay} must RE-PERFORM for one record, judged before
 * anything moves: the table its act read, or the sentence saying why the act
 * cannot be performed again. `undefined` when there is nothing to
 * re-perform, which is almost every record.
 *
 * **A commit records enough of an act to perform it again, or it is not a
 * record of the act.** Only one kind of act needs re-performing — an analysis
 * that WRITES A COLUMN, because a column's values are the one thing no log
 * carries (`../../../data/README.md`) — and the one thing such a re-performance
 * needs is the table the analysis read. So that is what the record carries
 * ({@link AnalysisAct}) and what this reads back — on BOTH lanes, since a
 * `kind:'test'` analysis's `pValue` slot carries the same act plus its p
 * (`TestAct`). One question, asked once, of every record that has an answer.
 *
 * An analysis this session does not declare is NOT unperformable, and that
 * distinction is the whole line: nothing will be re-performed wrongly,
 * because nothing will be attempted at all. The replay lands the record and
 * files a gap, and the honest consequence — `needs-column` on a later read —
 * is visible. An act that WOULD be attempted, over rows nobody can name, is
 * the opposite: it would land real numbers under real provenance and look
 * exactly like a correct answer.
 *
 * Its table is one the dashboard declares, or one that an earlier step of its
 * path cut (`cuts`): the replay cuts that one again before it performs this act. (Where
 * the dashboard has come to declare that name too, the cut is a gap and its rows are read.)
 *
 * `analysis` is what the act ran: `module`, the record its commit carries, or — as a
 * commit cannot carry code — this session's own under its id. Asked while the log's own
 * declarations are not in force yet, so that a record one of them declares there is
 * never taken for the code.
 */
export function actToReperform(session: LiveSession, record: CommitRecord, cuts: CutTables): { readonly module?: RegisteredAnalysis; readonly performs?: ToPerform } | { readonly unperformable: string } | undefined {
  if (!record.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) return undefined;
  const analysisId = record.viewId.slice(ANALYSIS_VIEW_PREFIX.length);
  const carried = analysisActOf(record.value)?.def;
  // AN ACT MAY BRING ITS OWN DECLARATION. A builtin record is data, so it
  // rides on the commit and the analysis can be rebuilt from the log alone —
  // which is what makes a formula somebody typed into the desk, or a whole
  // dashboard a person made in the wizard, replayable with nothing registered
  // on this session first. Built here, in the judge, and REGISTERED only in
  // the apply phase: `registerAnalysisSlot` returns a value and touches
  // nothing, so a record that cannot be built refuses the replay with the
  // library's own sentence and the session exactly as it was.
  let module: RegisteredAnalysis | undefined;
  if (carried !== undefined) {
    try {
      // THIS dashboard's relations and absence vocabularies, never the log's:
      // both are declared, not recorded, so a replayed `bringOver` follows the
      // joins the session it is landing in permits — and follows none where
      // none are declared — and a replayed derived column keeps the silence
      // this dashboard declares rather than one a log could have carried in.
      // One that the page did not bring stands for itself, and is said to be missing where it would run (`./restore.ts`).
      module = fromRecord(analysisId, carried, builtinContext(session));
    } catch (error) {
      return { unperformable: `analysis "${analysisId}" carries a declaration this library cannot build: ${messageOf(error)}` };
    }
  }
  const analysis = module ?? session.analysis(analysisId);
  // An analysis that left NOTHING outside the log has nothing to re-perform — but a declaration the log
  // carries is still handed back, so the apply phase REGISTERS it: the log does declare it, and a gap
  // saying this session does not would be false twice over (it is declared, and it wrote nothing).
  // Two channels leave something outside: a COLUMN on the table it read, and a TABLE beside it. The
  // rest — a statistic, a fit, a geometry — are wholly in their own answer.
  const act = analysisActOf(record.value);
  // …and what a commit of code says it landed counts, whatever this session has under its id by now. Code there is taken for what
  // ran, and so it runs where that landed no column too, as a test can: `why` answers for it. A record is not what ran, and fills
  // no declared table either.
  const saidOfCode = module === undefined ? act?.lands : undefined;
  const nothingToMake = saidOfCode?.length === 0 && analysis?.record !== undefined;
  if (analysis === undefined || !landsOutsideTheLog(session, analysis) || nothingToMake) return module !== undefined ? { module } : undefined;
  if (act === undefined) {
    // Both lanes carry the act now — the `__analysis__` one and the `pValue`
    // one — so this is reached only by a record this library did not write:
    // a foreign log, or a hand-built one. Refusing says so; guessing would
    // land real numbers under real provenance and look correct.
    return { unperformable: `analysis "${analysisId}" writes ${analysis.def.produces === 'columns' ? 'columns' : 'a table'}, and the record does not say which table it read` };
  }
  if (!session.runtime.tables.includes(act.table)) {
    const cut = cuts.at(record.parent);
    if (!cut.has(act.table)) {
      return { unperformable: `analysis "${analysisId}" read table "${act.table}", which this dashboard does not declare and no earlier step of its path cut — the tables there are ${[...session.runtime.tables, ...cut].join(', ')}` };
    }
  }
  const cut = saidOfCode === undefined ? cutOf(analysis) : undefined; // code cuts no table
  return { ...(module !== undefined ? { module } : {}), performs: { table: act.table, analysis, ...(cut !== undefined ? { cut } : {}) } };
}

/**
 * Does this analysis leave anything OUTSIDE the log for a replay to rebuild?
 *
 * Two channels do. A COLUMN lands on the table it read. A TABLE lands beside
 * it — through either of the two doors a computed table has. Under a
 * record that says it cuts one (an aggregate), riding on the act, because the slot, the key and the
 * relation back to the parent are all minted from that record and from
 * nothing else. Or into a DECLARED table the def says this act fills
 * (`../../../def/actFilled.ts`), where none of those are minted and the rows are
 * the whole landing. Everything else — a statistic, a fit, a geometry — is
 * wholly inside its own answer, and re-running it would spend the walk's time
 * to arrive back where the log already is.
 *
 * The rows are on neither record, which is what makes both replayable at all:
 * they are recomputed from the declaration over the parent as it stands.
 */
export function landsOutsideTheLog(session: LiveSession, analysis: RegisteredAnalysis): boolean {
  if (analysis.def.produces === 'columns') return true;
  if (analysis.def.produces !== 'table') return false;
  return cutOf(analysis) !== undefined || tableFilledBy(session.runtime.def, analysis.id) !== undefined;
}
