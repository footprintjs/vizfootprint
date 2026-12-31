import { columnsLandedBy } from '../../../def/builtin/columns.js';
import type { BuiltinAnalysisDecl } from '../../../def/builtin/names.js';
import type { CommitRecord } from '../../../log/index.js';
import { holdersOf } from '../../names/decide.js';
import { heldWhereMade, landedWhereMade } from '../../names/landed.js';
import { isAgentDeclarer, spoken, whose, type AnalysisHolder, type LandedName, type NameDeclarer } from '../../names/rule.js';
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
  const { record, act } = step;
  const landed = landedWhereMade(session.runtime, step.analysisId, record, act);
  const kept = notItsToTake(session, step, landed);
  const lands = landed.filter((name) => !kept.some((one) => one.name === name));
  return { lands, holds: heldWhereMade(lands, record, act), ...(kept.length === 0 ? {} : { notGiven: notGivenWords(step, kept) }) };
}

/** A name that is somebody's who is not an agent. */
interface KeptName {
  readonly name: LandedName;
  readonly holder: AnalysisHolder;
}

/**
 * THE COLUMNS THAT AN OLDER STEP MAY NOT HAVE MADE, and that are somebody else's.
 *
 * `bringOver` names its columns after the relations of the dashboard. A commit names them since, but one of 14.0.0 or
 * before does not. Where the dashboard that opens the log declares one more relation, such a step makes a column here that
 * it did not make there, and nobody can tell. An agent may not take a name from somebody who is not one, nor one that an
 * analysis of theirs is declared to write (`../../names/decide.ts` · `holdersOf`). So a step that ran what an agent declared,
 * or nobody knows who, is not given such a name. Any other step makes what it makes here.
 */
function notItsToTake(session: LiveSession, { commit, record, act, declarer }: StepOnLog, lands: readonly LandedName[]): readonly KeptName[] {
  if (record === undefined || act?.lands !== undefined || (declarer !== undefined && !isAgentDeclarer(declarer))) return [];
  const itself = columnsLandedBy(record, []);
  const open = lands.filter(({ kind, name }) => kind === 'column' && !itself.includes(name));
  if (open.length === 0) return [];
  const world = nameWorld(session, commit.parent);
  return open.flatMap((name) => {
    const holder = holdersOf(world, name).find(({ declarer: whoseIt }) => !isAgentDeclarer(whoseIt));
    return holder === undefined ? [] : [{ name, holder }];
  });
}

function notGivenWords({ commit, analysisId }: StepOnLog, kept: readonly KeptName[]): string {
  const held = kept.map(({ name, holder }) => `${spoken(name)}, which analysis "${holder.analysisId}" ${holder.landed ? 'holds' : 'is declared to write'}, ${whose(holder.declarer)}`).join(', and ');
  return `commit ${commit.id} ran analysis "${analysisId}" and does not say which columns it landed. With the relations of this dashboard it would land ${held}. Nothing shows that it did, and so it does not here`;
}
