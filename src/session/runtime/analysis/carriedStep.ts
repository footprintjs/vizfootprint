import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { registerAnalysisSlot } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { CommitRecord } from '../../../log/index.js';
import { recordById } from '../../../log/log.js';
import { escapeQuote } from '../../../name/quote.js';
import { isAgentDeclarer, whose } from '../../names/rule.js';
import { analysisActOf, columnsOfRows } from '../../namespaces.js';
import type { GapCode, GapOp, GapRow } from '../../types.js';
import { noteRefused } from '../changes/refusal.js';
import type { AbsentName } from '../read/derived.js';
import { absentHere, landedWhereMade, picksHere, readsAbsent, readsAbsentWords, type ActReading, type MissingRead } from '../replay/notMade.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from './context.js';

/**
 * A STEP CARRIED TO ANOTHER PATH IS THE STEP IT WAS (`bringOver`, `adoptPath`):
 * what it ran, over the table it read.
 *
 * An id says which analysis, not which declaration of it, and it may have been declared
 * again since, in the same turn too. So what a step ran is read off the step, never off
 * what is in force: the record on its commit or, as a commit cannot carry code, the code
 * this session ran it with (`SessionState.ranCode`). The act DECLARES NOTHING: what is in
 * force under the id stays in force, and stays its declarer's, so an assistant whose path
 * a person adopted can still correct its own analysis. Where that is another record than
 * the step's, the commit says so (`AnalysisAct.declares`).
 */

/** What a step ran, for the act that carries it to another path. */
export interface CarriedStep {
  readonly analysis: RegisteredAnalysis;
  /** The columns of the rows it was handed, where they were the table's own rows with these columns only (`AnalysisAct.rows`). The act hands over the same from its own path's table. */
  readonly columns?: readonly string[];
}

/**
 * What such an act runs, by the cause that was made for it. Private to the library and
 * used once: a `replayedFrom` is a caller's to write, and decides nothing. (So a host that
 * wraps `dispatch` hands on the cause it was given: the act of a copy is a plain run.)
 */
const carried = new WeakMap<Cause, CarriedStep>();

/** An analysis step, as its commit tells it. */
export interface StepTold extends Omit<ActReading, 'analysis' | 'picks'> {
  readonly commitId: string;
  readonly analysisId: string;
  /** Absent where nobody here knows what it ran. */
  readonly analysis: RegisteredAnalysis | undefined;
}

export function stepTold(session: LiveSession, { id: commitId, parent: madeOn, viewId, value }: CommitRecord): StepTold {
  const analysisId = viewId.slice(ANALYSIS_VIEW_PREFIX.length);
  const act = analysisActOf(value);
  const code = session.ranCode.get(commitId);
  const analysis = act?.def === undefined ? code?.analysis : registerAnalysisSlot(analysisId, act.def, builtinContext(session));
  return { commitId, analysisId, act, analysis, table: act?.table ?? session.defaultTable, lands: landedWhereMade(session, analysisId, analysis?.record, act), madeOn, ranHere: code?.here === true };
}

/** Why a step is not carried. */
export interface NotCarried {
  readonly code: GapCode;
  readonly detail: string;
  /** The analysis or the view of the step. */
  readonly target: string;
  /** The app handed in rows, for this step or for one whose answer it read. */
  readonly given: boolean;
  /** What it read and what is missing here, where that is why. */
  readonly missing?: AbsentName;
}

/** …where it read what is missing here. */
export function readAbsent(session: LiveSession, { commitId, analysisId }: StepTold, missing: MissingRead): NotCarried {
  const then = missing.pick?.apart === undefined ? ', and then bring this step over' : '';
  return notCarriedFor(missing, analysisId, `${readsAbsentWords(commitId, analysisId, missing)}this step is not carried — ${wayBack(session, missing)}${then}`);
}

/**
 * What to do so that a step finds here what is missing. The act that had landed it for the step is an earlier one, and is
 * brought over first: whoever goes this way comes to its end. An act that is only missing here may be a later one, which
 * needs the step itself. It is run here then, or the pick that asks for it is cleared.
 */
export function wayBack(session: LiveSession, { commitId, analysisId, pick, neverHad }: MissingRead): string {
  const carried = neverHad === undefined && notToBeMade(stepTold(session, recordById(session.log, commitId)!)) === undefined;
  const first = carried ? `bring commit ${commitId} over first` : `run analysis ${escapeQuote(analysisId)} here first`;
  if (pick?.apart !== undefined) return `${first}, then bring over what that view picked, and then this step`;
  return pick?.here ? `clear that pick, or ${first}` : first;
}

/** A step of any kind that read what is missing here, in these words. */
export function notCarriedFor(missing: AbsentName, target: string, detail: string): NotCarried {
  return { code: missing.kind === 'column' ? 'needs-column' : 'needs-backend-data', detail, target, given: missing.given, missing };
}

/** The refusal of a step in the gap ledger, and on the trail of who asked. */
export function refuseCarried(session: LiveSession, op: GapOp, { code, detail, target }: NotCarried, actor: Actor): GapRow {
  const gap = session.gapLedger.file(code, op, detail, target);
  noteRefused(session, actor, gap);
  return gap;
}

/** Why nobody can make a step again as the step it was: no log carries its rows, or nobody here knows what it ran. */
export function notToBeMade({ commitId, analysisId, act, analysis }: StepTold): NotCarried | undefined {
  if (act?.rows === 'given') {
    return { code: 'guard-failed', detail: `commit ${commitId} ran analysis ${escapeQuote(analysisId)} over rows that the app handed in, and no log carries them: over this path's rows it would be another answer — run it again here, with the rows it is to have`, target: analysisId, given: true };
  }
  if (analysis !== undefined) return undefined;
  return { code: 'needs-analysis-kind', detail: `commit ${commitId} does not say what it ran under analysis ${escapeQuote(analysisId)}, as a commit cannot carry code, and this session declared nothing there when it replayed the log — declare it and replay again`, target: analysisId, given: false };
}

/** Why this session cannot carry a step: it read what no replay made again (`../replay/notMade.ts`), so its answer would be another one here. */
export async function readsMissing(session: LiveSession, step: StepTold): Promise<NotCarried | undefined> {
  const missing = await readsAbsent(session, { ...step, analysis: step.analysis!, picks: picksHere(session) }, absentHere(session));
  return missing === undefined ? undefined : readAbsent(session, step, missing);
}

/** Have the act of `cause` run what the step it carries ran, or say why not. Only a session that misses something reads for it: the others take the turns they always took. */
export function carryStep(session: LiveSession, cause: Cause): NotCarried | undefined | Promise<NotCarried | undefined> {
  const step = stepTold(session, recordById(session.log, cause.replayedFrom!)!);
  const why = notToBeMade(step);
  if (why !== undefined) return why;
  const columns = columnsOfRows(step.act);
  carried.set(cause, { analysis: step.analysis!, ...(columns === undefined ? {} : { columns }) });
  return session.notMade.length === 0 ? undefined : readsMissing(session, step);
}

/** What the act of `cause` runs in place of what is in force under its id, once. */
export function takeCarried(cause: Cause): CarriedStep | undefined {
  const step = carried.get(cause);
  carried.delete(cause);
  return step;
}

/** Why an agent does not carry a step that ran another declaration than the one in force under `id`: no agent declared that one. */
export function barredToAgents(session: LiveSession, id: string): string | undefined {
  const declarer = session.analysisDeclaredBy(id);
  return isAgentDeclarer(declarer)
    ? undefined
    : `this step ran another declaration than the one in force under ${escapeQuote(id)}, ${whose(declarer)}: an agent runs an analysis as it is declared now, or not at all — a person may bring the step over, or what it ran may be declared under another id`;
}
