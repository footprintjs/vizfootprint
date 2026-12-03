import { earlierAnswerName, printedName } from '../answerName.js';
import { earlierRevisionSentence, type EarlierRevision } from '../earlierRevision.js';
import { listed, quoted } from '../quoted.js';

/**
 * WHY THE BUDGETED DOOR REBUILT NOTHING — `applySurfaceDelta(held, reply,
 * { budgetedOverview: true })` (`./consume.ts`).
 *
 * A cause is data, and this file is the one owner of the words. Each sentence
 * says what is true of the two values the door was handed, and its advice
 * leads somewhere when it is followed: a partial reply is read as it is, and
 * the answer the reader holds stays good. Text that came in on a value (a
 * part name, a position, a session) is printed only through `../quoted.ts`,
 * cut and escaped as the form without options prints it.
 */
export type DoorCause =
  /** The reply's `ok` is not `true`. */
  | { readonly why: 'not-answer' }
  /** A partial reply that carries `pathEventsPage`: it comes from a port with path-event paging. */
  | { readonly why: 'paging' }
  /** The reply is partial. `overBudget` holds the parts it names "over-budget"; `notAsked` counts its "not-asked" rows. */
  | { readonly why: 'partial'; readonly overBudget: readonly unknown[]; readonly notAsked: number }
  /** The reply's `overviewCoverage` is none of "complete", "delta" and "partial"; `value` is absent when it has none. */
  | { readonly why: 'coverage'; readonly present: boolean; readonly value?: unknown }
  /** A reply marked complete or delta whose `basis`, `since` or `omitted` is not what such a reply carries. */
  | { readonly why: 'shape'; readonly field: 'basis' | 'since' | 'omitted' }
  /** A delta, and the held value is not a complete answer it could be laid over. */
  | { readonly why: 'held'; readonly requested: unknown; readonly held: 'nothing' | 'not-complete' | 'reply' | 'no-position' }
  /** A delta made from another answer than the one held. */
  | { readonly why: 'mismatch'; readonly requested: unknown; readonly by: 'session'; readonly made: readonly [unknown, unknown]; readonly holds: readonly [unknown, unknown] }
  | { readonly why: 'mismatch'; readonly requested: unknown; readonly by: 'position'; readonly heldAt: unknown }
  | { readonly why: 'mismatch'; readonly requested: unknown; readonly by: 'content'; readonly base: string }
  /** A delta whose `since.madeFrom` is an answer name a library of version 3 wrote (`a-<length>-<8 hex>`), never compared. */
  | { readonly why: 'earlier-name'; readonly name: string }
  /** A delta, and the reply or the answer held names its definition by a revision a library of version 3 wrote (`r-<8 hex>`), never compared. */
  | { readonly why: 'earlier-revision'; readonly earlier: EarlierRevision }
  /** A delta that names the held answer as its base and still does not lay over it. */
  | { readonly why: 'overlay' };

const KEPT = 'Nothing was applied, and the answer you hold, if any, is as good as it was.';
const AS_SERVED = 'Nothing was applied. Hand this door the reply as the port served it.';
const WHOLE =
  'A port opened with `overviewMaxBytes` and without `pathEventPaging` answers a call with no arguments with a complete answer when the whole answer fits its budget, ' +
  'and a call with `since` set to the `basis.readPosition` of a complete answer you hold with a delta from it while it still holds that position, ' +
  'when that delta fits and rebuilds the answer exactly; ' +
  'this form rebuilds a whole answer from either. A port with `pathEventPaging` serves partial replies only.';
const ASK_COMPLETE = 'ask the port that made the reply again with no arguments and, when that reply is complete, keep the `answer` this door hands back for it';
const parts = (count: number): string => `${count} part${count === 1 ? '' : 's'}`;

function leftOut(overBudget: readonly unknown[], notAsked: number): string {
  const asked = `${parts(notAsked)} not asked for with \`of\` ("not-asked")`;
  if (overBudget.length > 0) {
    return `it leaves out ${parts(overBudget.length)} that did not fit the port's reply budget ("over-budget"): ${listed(overBudget.map(quoted))}` +
      (notAsked > 0 ? `, and ${asked}.` : '.');
  }
  return notAsked > 0 ? `it leaves out ${asked}.`
    : 'it names no part "over-budget" or "not-asked", and a reply to a call with `of` is partial whatever it carries.';
}

/** One sentence or a few: what is true of the two values, and what the reader can do. */
export function doorSentence(cause: DoorCause): string {
  switch (cause.why) {
    case 'not-answer':
      return 'The reply is not an answer: its `ok` is not `true` (a port\'s refusal carries `ok: false`, and says why in `detail` when it can). ' + KEPT;
    case 'paging':
      return 'The reply carries `pathEventsPage`, so it comes from a port with path-event paging, and every overview such a port serves is partial: ' +
        `no reply of that port rebuilds a whole answer, through this form or the form without options. ${KEPT} ` +
        'Read each reply as it is. Its path events that are not inline are read in pages: call the paths tool with `action` "events" and `after` set to ' +
        '`pathEventsPage.after`, then to each page\'s `next`, until it is null (when `pathEventsPage.after` is null, every event is inline).';
    case 'partial':
      return `The reply is partial (\`overviewCoverage\` "partial"): ${leftOut(cause.overBudget, cause.notAsked)} ` +
        `A partial reply is read as it is: neither form of this door makes a whole answer from it. ${KEPT} ${WHOLE}` +
        (cause.overBudget.length > 0 ? ' Only the host can raise the budget.' : '');
    case 'coverage':
      return cause.present
        ? `The reply's \`overviewCoverage\` is ${quoted(cause.value)}: this form rebuilds a whole answer only from "complete" and "delta", and any other reply is read as it is. ${KEPT}`
        : 'The reply carries no `overviewCoverage`, so it is not a reply of a port opened with `overviewMaxBytes`, the only replies this form reads. ' +
          'Nothing was applied. Hand such a reply to the form without options, `applySurfaceDelta(held, reply)`.';
    case 'shape':
      return `The reply is marked "complete" or "delta", and its \`${cause.field}\` is not what such a reply of a port opened with \`overviewMaxBytes\` carries ` +
        `(${SHAPES[cause.field]}). ${AS_SERVED}`;
    case 'held':
      return `The reply is a delta: it holds only what moved since position ${quoted(cause.requested)}. ${HELD[cause.held]} ` +
        `Nothing was applied. Apply it to the complete answer read at that position, or ${ASK_COMPLETE}.`;
    case 'mismatch':
      return `The held overview does not match this reply: the reply holds what moved since position ${quoted(cause.requested)}, and ${mismatch(cause)}`;
    case 'earlier-name':
      return `${earlierAnswerName(cause.name)} Nothing was applied: ${ASK_COMPLETE}.`;
    case 'earlier-revision':
      return `${earlierRevisionSentence(cause.earlier)} Nothing was applied: ${ASK_COMPLETE}.`;
    case 'overlay':
      return 'The reply is a delta that names the answer you hold as the one it was made from, and it still cannot be laid over it: ' +
        `it orders an entry that neither it nor that answer carries, so it is not a delta a port of this library made from that answer. ${KEPT} Ask the port again.`;
  }
}

const SHAPES = {
  basis: 'a `readPosition` this library issues, "r-" and a UUID, and a `session` and a `revision`, each a string',
  since: 'on a complete reply, no `since`, or one whose `served` is "full" and whose `reason` is "not-held" or "delta-not-served"; ' +
    'on a delta, `served` "delta" and on `madeFrom` the name of the answer it was made from',
  omitted: 'a complete reply has no `omitted`, and a delta lists there only parts "unchanged-since"',
} as const;

const HELD = {
  nothing: 'You hold nothing to lay it over.',
  'not-complete': 'The value you hold is not a complete answer (one with `ok: true`, `overviewCoverage` "complete" and no `omitted`), so the delta cannot be laid over it.',
  reply: 'The value you hold carries `since`, so it is a reply as the port served it, and a delta is laid only over the `answer` this door hands back for such a reply.',
  'no-position': 'The answer you hold names no `basis.readPosition` this library issues, so it cannot be shown to be the answer the delta was asked from.',
} as const;

function mismatch(cause: Extract<DoorCause, { why: 'mismatch' }>): string {
  switch (cause.by) {
    case 'session': {
      const [session, revision] = cause.made;
      const [heldSession, heldRevision] = cause.holds;
      const differs = session === heldSession
        ? `was made at revision ${printedName(revision)} of session ${quoted(session)}; the answer you hold names revision ${printedName(heldRevision)} of that session. ` +
          'A delta applies only to an answer of the revision that made it.'
        : `was made by session ${quoted(session)}, revision ${printedName(revision)}; the answer you hold names session ${quoted(heldSession)}, ` +
          `revision ${printedName(heldRevision)}. A delta applies only to an answer of the session that made it.`;
      return `${differs} Nothing was applied: ${ASK_COMPLETE}.`;
    }
    case 'position':
      return `the answer you hold was read at position ${quoted(cause.heldAt)}. Nothing was applied. Apply the reply to the answer read at ${quoted(cause.requested)}, ` +
        `or ask again with \`since\` set to ${quoted(cause.heldAt)} and no \`of\`.`;
    case 'content':
      return `names the answer it was made from, ${printedName(cause.base)}. The answer you hold names that position too, but its content gives another name, ` +
        `so it is not that answer. Nothing was applied: apply the reply to the answer it was made from, or ${ASK_COMPLETE}.`;
  }
}
