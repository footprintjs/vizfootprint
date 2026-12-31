import type { BuiltinAnalysisDecl } from '../../../def/builtin/names.js';
import type { CommitRecord } from '../../../log/index.js';
import { heldWhereMade, landedWhereMade } from '../../names/landed.js';
import type { NameLanded } from '../../names/ledger.js';
import { isAgentDeclarer, sameName, type LandedName, type NameDeclarer } from '../../names/rule.js';
import type { AnalysisAct } from '../../namespaces.js';
import { holderOf } from '../analysis/nameWorld.js';
import { branchPath } from '../navigation/lineage.js';
import type { LiveSession } from '../state.js';

/** What a step landed where it was made, as its replay takes it. */
export interface StepLanded {
  /** The names that it is to make again. */
  readonly lands: readonly LandedName[];
  /** The names that it holds from its commit on, whether they can be made again or not, and who holds each beside it ({@link keptBeside}). */
  readonly holds: readonly NameLanded[];
}

/** A step on the log: its commit, what it ran, and whose that was. */
export interface StepOnLog {
  readonly commit: Pick<CommitRecord, 'id' | 'parent'>;
  readonly analysisId: string;
  /** For code the record, if any, that this session has under its id by now (`landedWhereMade`). */
  readonly record: BuiltinAnalysisDecl | undefined;
  readonly act: AnalysisAct | undefined;
  readonly declarer: NameDeclarer | undefined;
}

/**
 * What a step landed, asked before the session makes it again. The session has read the steps before it already, so it
 * knows who holds which name where the step was made.
 */
export function stepLanded(session: LiveSession, step: StepOnLog): StepLanded {
  const { record, act, declarer } = step;
  const lands = landedWhereMade(session.runtime, step.analysisId, record, act);
  // the measures of a table that this dashboard has come to declare are held for a person, and for nobody where an agent cut it
  const holds = lands.length === 0 && isAgentDeclarer(declarer) ? lands : heldWhereMade(lands, record, act);
  return { lands, holds: keptBeside(session, step, holds) };
}

/**
 * THE NAMES THAT AN AGENT'S OLDER STEP DOES NOT TAKE AWAY from whoever is not an agent.
 *
 * A commit of 14.0.0 or before need not show what its step took. `bringOver` calls its columns after the relations of the
 * dashboard, and there may be one more here than where it ran. A step can have landed only some of its columns. And the
 * host may have declared what the agent ran. Such a log is read as it always was: the step makes what its record gives
 * here. But the name is still that of whoever had it, too, so that no agent is given it.
 *
 * Unless the commit says that it took the name from that very analysis (`supersedes`): it was an agent's there, whoever has
 * it here.
 */
function keptBeside(session: LiveSession, { commit, act, declarer }: StepOnLog, holds: readonly LandedName[]): readonly NameLanded[] {
  if (act?.declaredBy !== undefined || !isAgentDeclarer(declarer)) return holds;
  const path = branchPath(session, commit.parent).map(({ id }) => id);
  const saysItTook = (name: LandedName, from: string): boolean => (act?.supersedes ?? []).some((taken) => taken.heldBy === from && sameName(taken, name));
  const keeps = (name: LandedName, commitId: string): boolean => {
    const by = holderOf(session, commitId);
    return !isAgentDeclarer(by.declarer) && !saysItTook(name, by.analysisId);
  };
  return holds.map((name) => ({ ...name, beside: session.names.held(name.kind, name.table, path).get(name.name)?.commitIds.filter((id) => keeps(name, id)) }));
}
