import type { Actor } from '../../../cause/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { recordById } from '../../../log/log.js';
import { wordFor, type DeclaredBy } from '../../names/declarer.js';
import type { NameDeclarer } from '../../names/rule.js';
import type { LiveSession } from '../state.js';
import { isInForce } from './declaration.js';
import { declarerOnCommit } from './registry.js';

/**
 * WHO DECLARED WHAT AN ACT RUNS. Its commit says it, and the names that it lands answer
 * for that one from then on (`../../names/declarer.ts`), whoever ran it. `undefined` where
 * nobody can tell, as of what an older log left in force.
 */
export type RanBy = NameDeclarer | 'this act' | undefined;

/**
 * …of an act that brings no declaration of its own, as it commits: who declared what is in
 * force, where that is what it ran. Something else may have come in force since it began, or a
 * step may have been brought over that ran something else: `otherwise` is who declared that.
 */
export const ranByNow = (session: LiveSession, id: string, ran: RegisteredAnalysis, otherwise: NameDeclarer | undefined): RanBy => (isInForce(session, id, ran) ? session.analysisDeclaredBy(id) : otherwise);

/** The word for its commit. */
export function whoseRan(ranBy: RanBy, actor: Actor): DeclaredBy | undefined {
  if (ranBy === undefined) return undefined;
  return ranBy === 'this act' ? actor : wordFor(ranBy);
}

/** Note it, now that its commit landed. A declaration that had not landed, the act's own too, is known by this commit from here on. */
export function noteRanBy(session: LiveSession, commitId: string, ranBy: RanBy): void {
  if (ranBy !== undefined) session.stepDeclaredBy.set(commitId, ranBy === 'this act' || ranBy.by === 'unlanded' ? declarerOnCommit(recordById(session.log, commitId)!) : ranBy);
}
