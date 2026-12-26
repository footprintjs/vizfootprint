import type { Cause } from '../../../cause/index.js';
import { registerAnalysisSlot } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { recordById } from '../../../log/log.js';
import { escapeQuote } from '../../../name/quote.js';
import { isAgentDeclarer, whose } from '../../names/rule.js';
import { analysisActOf } from '../../namespaces.js';
import type { GapCode } from '../../types.js';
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

/** Have the act of `cause` run what the step it carries ran — or say why nobody here can: its rows are on no log, or nobody knows what it ran. */
export function carryStep(session: LiveSession, id: string, cause: Cause): { readonly code: GapCode; readonly detail: string } | undefined {
  const from = cause.replayedFrom!;
  const act = analysisActOf(recordById(session.log, from)!.value);
  if (act?.rows === 'given') {
    return { code: 'guard-failed', detail: `commit ${from} ran analysis ${escapeQuote(id)} over rows that the app handed in, and no log carries them: over this path's rows it would be another answer — run it again here, with the rows it is to have` };
  }
  const record = act?.def;
  const module = record === undefined ? session.ranCode.get(from) : registerAnalysisSlot(id, record, builtinContext(session));
  if (module === undefined) {
    return { code: 'needs-analysis-kind', detail: `commit ${from} does not say what it ran under analysis ${escapeQuote(id)}, as a commit cannot carry code, and this session declared nothing there when it replayed the log — declare it and replay again` };
  }
  carried.set(cause, { analysis: module, ...act?.rows });
  return undefined;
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
