import { columnsLandedBy } from '../../../def/builtin/columns.js';
import type { BuiltinAnalysisDecl } from '../../../def/builtin/names.js';
import type { CommitRecord } from '../../../log/index.js';
import type { HeldBy } from '../../names/decide.js';
import { heldWhereMade, landedWhereMade } from '../../names/landed.js';
import { isAgentDeclarer, spoken, whose, type LandedName, type NameDeclarer } from '../../names/rule.js';
import type { AnalysisAct } from '../../namespaces.js';
import { nameWorld } from '../analysis/nameWorld.js';
import type { LiveSession } from '../state.js';

/** What a step landed where it was made, as its replay takes it. */
export interface StepLanded {
  /** The names that it is to make again. */
  readonly lands: readonly LandedName[];
  /** The names that it holds from its commit on, whether they can be made again or not. */
  readonly holds: readonly LandedName[];
  /** What it would make here and is not given, in words ({@link notItsToTake}). */
  readonly notGiven?: string;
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
  const landed = landedWhereMade(session.runtime, step.analysisId, record, act);
  const kept = notItsToTake(session, step, landed);
  const lands = landed.filter((name) => !kept.some((one) => one.name === name));
  // the measures of a table that this dashboard has come to declare are held for a person, and for nobody where an agent cut it
  const holds = lands.length === 0 && isAgentDeclarer(declarer) ? lands : heldWhereMade(lands, record, act);
  return { lands, holds, ...(kept.length === 0 ? {} : { notGiven: notGivenWords(step, kept) }) };
}

/** A name that a step is not given, and who holds it. */
interface KeptName {
  readonly name: LandedName;
  readonly holder: HeldBy;
}

/**
 * THE COLUMNS THAT AN OLDER STEP MAY NOT HAVE MADE, and that another analysis holds there.
 *
 * `bringOver` names its columns after the relations of the dashboard. A commit names them since, but one of 14.0.0 or
 * before does not. Where the dashboard that opens the log declares one more relation, such a step makes a column here that
 * it did not make there. The log tells the two apart as far as it can: what an agent declared takes no column from
 * whoever is not one, and where it took one from an agent its commit says so (`supersedes`). So a step that ran what an
 * agent declared, or nobody knows who, is not given a column that another analysis holds, unless its commit says that it took
 * it. A person can have run what an agent declared, and have taken a column so. The log does not tell, and it is not given either.
 *
 * Asked of what is HELD where the step was made, and never of what is only declared: that is no column yet, and the log may
 * have declared it after the step. Nor is it asked of what the same analysis made before: that one is its own.
 */
function notItsToTake(session: LiveSession, { commit, analysisId, record, act, declarer }: StepOnLog, lands: readonly LandedName[]): readonly KeptName[] {
  if (record === undefined || act?.lands !== undefined || (declarer !== undefined && !isAgentDeclarer(declarer))) return [];
  const said = [...columnsLandedBy(record, []), ...(act?.supersedes ?? []).map(({ name }) => name)];
  const open = lands.filter(({ kind, name }) => kind === 'column' && !said.includes(name));
  if (open.length === 0) return [];
  const world = nameWorld(session, commit.parent);
  return open.flatMap((name) => {
    const holder = world.held('column', name.table).get(name.name)?.find((by) => by.analysisId !== analysisId && !isAgentDeclarer(by.declarer));
    return holder === undefined ? [] : [{ name, holder }];
  });
}

function notGivenWords({ commit, analysisId }: StepOnLog, kept: readonly KeptName[]): string {
  const held = kept.map(({ name, holder }) => `${spoken(name)}, which analysis "${holder.analysisId}" holds, ${whose(holder.declarer)}`).join(', and ');
  return `commit ${commit.id} ran analysis "${analysisId}" and does not say which columns it landed. With the relations of this dashboard it would land ${held}. Its commit does not say that it did, and so what is held there stays, also for the steps that read it later`;
}
