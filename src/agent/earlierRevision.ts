/**
 * A REVISION WRITTEN BY 3.x ON AN ANSWER'S BASIS — at the delta door, never
 * compared.
 *
 * Both forms of the door ask whether the reply and the answer held were made
 * by one session of one definition (`./admitDelta.ts · sameSession`). Version 3
 * of this library wrote `basis.revision` as `r-<8 hex>`, a 32-bit check; this
 * version writes the definition's SHA-256 content name (`../def/revision.ts`).
 * An answer kept from a 3.x port, or a reply of one, carries the old form, and
 * comparing it would say "another revision" where the truth is "named by
 * another rule". So both forms ask here first and refuse in one sentence.
 */
import { isEarlierRevision } from '../def/revision.js';
import { asPlainObject } from './plainObject.js';

/** Which value carries a 3.x revision, and that revision. */
export interface EarlierRevision {
  readonly side: 'reply' | 'held';
  readonly revision: string;
}

/** The first 3.x revision on the reply's basis, then on the held answer's, or `undefined` when neither carries one. */
export function earlierRevisionOf(made: unknown, held: unknown): EarlierRevision | undefined {
  for (const [side, basis] of [['reply', made], ['held', held]] as const) {
    const revision = asPlainObject(basis)?.['revision'];
    if (isEarlierRevision(revision)) return { side, revision };
  }
  return undefined;
}

/**
 * The one sentence both forms say first; each adds that nothing was applied
 * and its own way to ask again. The revision is printed whole: it is eight hex
 * digits after `r-`.
 */
export const earlierRevisionSentence = ({ side, revision }: EarlierRevision): string =>
  `${side === 'reply' ? 'The reply' : 'The answer you hold'} names its definition by the revision "${revision}", which an earlier version of this library (3.x) wrote. ` +
  'This version never compares such a revision with a revision, so it cannot tell whether the reply and the answer you hold come from one definition.';
