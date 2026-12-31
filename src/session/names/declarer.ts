/**
 * WHOSE DECLARATION A STEP RAN, as its commit says it (`AnalysisAct.declaredBy`).
 *
 * Who ran an analysis need not be who declared it: an agent runs what a person declared, and a
 * person runs what an agent declared. A name answers for who declared it (`./rule.ts`), so that
 * has to be in the log. The session that wrote it knows; whoever reads it cannot work it out. What
 * the host registered is not in the log, nor is a declaration whose own act was refused, nor who
 * brought code.
 *
 * So a commit says it wherever an agent is involved: every commit of an agent's act, and every
 * one that ran what an agent declared. A step that was brought over from another path says it
 * too, as that path may not be in the log. Any other commit says nothing, as no agent is
 * involved. Two kinds of commits lack the word though one may be: those of a version up to 14.0.0,
 * and those that ran what such a log left open. `./standing.ts` says how they are read.
 */
import { ACTORS, type Actor } from '../../cause/index.js';
import type { AnalysisAct } from '../namespaces.js';
import type { NameDeclarer } from './rule.js';

/** Who declared what a step ran, in the one word that its commit has for it. */
export type DeclaredBy = NonNullable<AnalysisAct['declaredBy']>;

export const isDeclaredBy = (value: unknown): value is DeclaredBy => value === 'definition' || value === 'host' || (ACTORS as readonly unknown[]).includes(value);

/** That word for a declarer. */
export const wordFor = (declarer: NameDeclarer): DeclaredBy => ('actor' in declarer ? declarer.actor : declarer.by);

/** The step that a commit is of: who acts, and whether it was brought over from another path. */
export interface StepOfCommit {
  readonly actor: Actor;
  readonly carried: boolean;
}

/** What a commit says of it: the word, or nothing. Where nobody can tell (`undefined`), it cannot say it either. */
export function declaredByOn(whose: DeclaredBy | undefined, { actor, carried }: StepOfCommit): Pick<AnalysisAct, 'declaredBy'> {
  return whose !== undefined && (actor === 'agent' || whose === 'agent' || carried) ? { declaredBy: whose } : {};
}

/** The declarer that a commit names with that word: an actor's act is known by the first commit that has its declaration. */
export function declarerSaidBy(commitId: string, says: DeclaredBy): NameDeclarer {
  if (says === 'definition') return { by: 'definition' };
  return says === 'host' ? { by: 'host' } : { by: 'act', commitId, actor: says };
}
