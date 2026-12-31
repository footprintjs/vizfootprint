/**
 * WHOSE DECLARATION A STEP RAN, as its commit says it (`AnalysisAct.declaredBy`).
 *
 * Who ran an analysis need not be who declared it: an agent runs what a person declared, and a
 * person runs what an agent declared. A name answers for who declared it (`./rule.ts`), so that
 * has to be in the log. The session that wrote it knows; whoever reads it cannot work it out. What
 * the host registered is not in the log, nor is a declaration whose own act was refused, nor who
 * brought code.
 *
 * So a commit says it where its actor would mislead: where one of the two, the actor and the
 * declarer, is an agent and the other is not. Two say it in any case. An agent's act of code
 * does, as no record shows that it brought any. And a step that was brought over from another
 * path does: that path may not be in the log. Any other commit says nothing, and ran what its
 * own actor declared, or no agent is involved.
 */
import { ACTORS, type Actor } from '../../cause/index.js';
import type { AnalysisAct } from '../namespaces.js';
import type { NameDeclarer } from './rule.js';

/** Who declared what a step ran, in the one word that its commit has for it. */
export type DeclaredBy = NonNullable<AnalysisAct['declaredBy']>;

export const isDeclaredBy = (value: unknown): value is DeclaredBy => value === 'definition' || value === 'host' || (ACTORS as readonly unknown[]).includes(value);

/** That word for a declarer. */
export const wordFor = (declarer: NameDeclarer): DeclaredBy => ('actor' in declarer ? declarer.actor : declarer.by);

/** The step that a commit is of: who acts, whether it ran code, and whether it was brought over from another path. */
export interface StepOfCommit {
  readonly actor: Actor;
  readonly ranCode: boolean;
  readonly carried: boolean;
}

/** What a commit says of it: the word, or nothing. Where nobody can tell (`undefined`), it cannot say it either. */
export function declaredByOn(whose: DeclaredBy | undefined, { actor, ranCode, carried }: StepOfCommit): Pick<AnalysisAct, 'declaredBy'> {
  if (whose === undefined) return {};
  const misleads = (whose === 'agent') !== (actor === 'agent');
  return misleads || carried || (ranCode && actor === 'agent') ? { declaredBy: whose } : {};
}

/** The declarer that a commit names with that word: an actor's act is known by the first commit that has its declaration. */
export function declarerSaidBy(commitId: string, says: DeclaredBy): NameDeclarer {
  if (says === 'definition') return { by: 'definition' };
  return says === 'host' ? { by: 'host' } : { by: 'act', commitId, actor: says };
}
