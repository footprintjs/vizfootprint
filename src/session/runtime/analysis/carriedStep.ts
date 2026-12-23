import type { Cause } from '../../../cause/index.js';
import { registerAnalysisSlot } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { recordById } from '../../../log/log.js';
import { escapeQuote } from '../../../name/quote.js';
import { isAgentDeclarer, whose } from '../../names/rule.js';
import { analysisActOf } from '../../namespaces.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from './context.js';
import { sameDeclaration } from './declaration.js';

/**
 * A STEP CARRIED TO ANOTHER PATH IS THE STEP IT WAS (`bringOver`, `adoptPath`):
 * the record it ran, over the table it read.
 *
 * An id says which analysis, not which record, and it may have been declared again
 * since. So the record is read off the step's own commit and run as it is written
 * there, as a replay runs it. The act DECLARES NOTHING: what is in force under the id
 * stays in force, and stays its declarer's, so an assistant whose path a person adopted
 * can still correct its own analysis. Its commit says so (`AnalysisAct.declares`).
 *
 * A step that ran what is in force now is a plain run of it, and says nothing of the kind.
 */

/**
 * The module such an act runs, by the cause that was made for it. Private to the library
 * and used once: a `replayedFrom` is a caller's to write, and decides nothing.
 */
const carried = new WeakMap<Cause, RegisteredAnalysis>();

/** Have the act of `cause` run the record of the step that it carries — or say why that step is not run again. */
export function carryRecord(session: LiveSession, id: string, cause: Cause): string | undefined {
  const record = analysisActOf(recordById(session.log, cause.replayedFrom!)!.value)?.def;
  const declarer = session.analysisDeclaredBy(id);
  if (record === undefined) {
    // the code under the id, or what the host or the definition has there, is taken for what ran, as a replay takes it
    const byAnAct = declarer?.by === 'act' || declarer?.by === 'unlanded';
    if (!byAnAct || session.analysis(id)!.record === undefined) return undefined;
    return `this step ran an analysis ${escapeQuote(id)} that its commit does not carry, as a commit cannot carry code, and the one in force now is a later one, ${whose(declarer)}: run now, it would be that one — declare what the step ran on this path, under another id to keep both`;
  }
  const module = registerAnalysisSlot(id, record, builtinContext(session));
  if (sameDeclaration(session, id, module)) return undefined;
  if (cause.requestedBy === 'agent' && !isAgentDeclarer(declarer)) {
    return `this step ran another record of analysis ${escapeQuote(id)} than the one in force, ${whose(declarer)}: an agent runs that analysis as it is declared now, or not at all — a person may bring the step over, or its record may be declared under another id`;
  }
  carried.set(cause, module);
  return undefined;
}

/** The module the act of `cause` runs in place of the one in force under its id, once. */
export function takeCarried(cause: Cause): RegisteredAnalysis | undefined {
  const module = carried.get(cause);
  carried.delete(cause);
  return module;
}
