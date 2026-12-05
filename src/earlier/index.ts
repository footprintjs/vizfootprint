/** Recognise the 3.x wire spellings when reading a saved value. */
import { quoted } from '../prose/quoted.js';

/** Exact 3.x HTTP and inline spellings. Other stamps, including server validators, are opaque. */
export const isEarlierSourceVersion = (version: string | null | undefined): boolean =>
  typeof version === 'string' && /^(?:hash:[0-9a-fA-F]{8}|inline:(?:0|[1-9][0-9]*)-[0-9a-f]{8})$/.test(version);

/**
 * Is this value a revision as a library of version 3 wrote one, `r-<8 lowercase hex>`?
 * A read position (`r-` and a UUID) is not: the pattern ends after the eight digits.
 */
export const isEarlierRevision = (value: unknown): value is string => typeof value === 'string' && /^r-[0-9a-f]{8}$/.test(value);

/** The compact offer form issued by 3.x, which carried a hash of the cursor. */
export const isEarlierOfferStamp = (stamp: unknown): boolean =>
  typeof stamp === 'string' && stamp.length === 10 && /^o-[0-9a-f]{8}$/.test(stamp);

/** Is this value a name as a library of version 3 wrote one, `a-<length>-<8 hex>`? A length of at most 16 digits. */
export const isEarlierAnswerName = (value: unknown): value is string =>
  typeof value === 'string' && /^a-[1-9][0-9]{0,15}-[0-9a-f]{8}$/.test(value);

/**
 * The one sentence both forms of the door say for a delta whose `since.madeFrom`
 * is an earlier name: what is true of it. Each form adds that nothing was
 * applied and its own way to ask for the answer again, which every version
 * of a port serves whole, with no name to check.
 */
export const earlierAnswerName = (name: string): string =>
  `The reply is a delta whose \`since.madeFrom\`, ${quoted(name)}, is an answer name made by an earlier version of this library (3.x), ` +
  'which this version never compares with an answer, so it cannot tell which answer the reply was made from.';

/** The ways forward every door that restores a history can offer: each is true at the ordered, column and join doors alike. */
const CHECKPOINT_RECOVERY =
  'Restore it with 3.x, or start a new history with the door you opened this one with (`openOrderedHistory`, `openColumnHistory`, ' +
  "or `openDashboardJoin` in mode 'create-source'). The commits in the checkpoint's `log` are still read: `session.replay` replays them into a fresh session.";

const subject = {
  reply: 'The reply names its definition',
  held: 'The answer you hold names its definition',
  checkpoint: 'This checkpoint names its dashboard',
  pointer: 'The path-origin pointer names its dashboard',
} as const;

/** The same revision has different consequences for a delta, a checkpoint and its pointer. */
export function revisionSentence(owner: keyof typeof subject, revision: string): string {
  const opening = `${subject[owner]} by the revision "${revision}", which an earlier version of this library (3.x) wrote. `;
  switch (owner) {
    case 'checkpoint':
      return opening +
        "This version never compares such a revision with a dashboard's, so it cannot tell whether the checkpoint was taken on this dashboard, " +
        `and nothing was restored. ${CHECKPOINT_RECOVERY}`;
    case 'pointer':
      return opening +
        "This version never compares such a revision with the checkpoint's, so nothing was restored. " +
        'Store the pointer again whenever you store a checkpoint this version took, from that history: its `lineage` and its `session.revision`.';
    default:
      return opening + 'This version never compares such a revision with a revision, so it cannot tell whether the reply and the answer you hold come from one definition.';
  }
}
