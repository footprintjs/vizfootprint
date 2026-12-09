import { listed, quoted } from '../quoted.js';
import { partNamesOf } from '../surfaceParts.js';

/**
 * WHY A BUDGETED OVERVIEW, A PAGING OVERVIEW OR A PATH-EVENT PAGE WAS REFUSED.
 *
 * A cause is data. This file is the one owner of the words: every sentence
 * these three routes put in a refusal's `detail` once they have read the
 * grant is written here, once. A caller that holds no grant is never given
 * a sentence of this file (`./README.md`, "A refusal says why"). Two
 * refusals keep their own words: `viz.paths`, and `viz.whats_here` with `of`
 * naming `acts` on a port opened with `acts`, refuse a call context that is
 * not a call identity before they read the grant, in the words of
 * `../../log/agentCall.ts`, as they did before this file; and an acts page
 * answers in its own.
 *
 * Text the caller sent reaches a sentence only through `../quoted.ts`: an
 * argument name or a part name is cut, escaped and counted there. A number, a
 * tool name and the part names are the port's own.
 */
export type Cause =
  /** The host's call context is not a call identity. */
  | { readonly why: 'context' }
  /** What stands in place of the arguments is not one plain object of plain values. */
  | { readonly why: 'arguments' }
  /** Keys the route does not take. `takes` is the route's own list. */
  | { readonly why: 'unlisted'; readonly keys: readonly (string | symbol)[]; readonly takes: readonly string[] }
  /** `since` is not a plain string, or is longer than every position (`./position.ts`). */
  | { readonly why: 'since'; readonly maxLength: number }
  /** `added`: the parts this port adds (`meanings`), named after the table's. */
  | { readonly why: 'of'; readonly added?: ReadonlySet<string> }
  /** A string in `of` that is not a part name. `sent` is the caller's own text. */
  | { readonly why: 'part'; readonly sent: string; readonly added?: ReadonlySet<string> }
  /** No reply to this request fits: not with every part it may leave out named in `omitted` either. */
  | { readonly why: 'budget'; readonly maxBytes: number }
  /**
   * The same, on a paging port, which decides served or refused with the path-event reference at its widest:
   * `reservedBytes` is the byte length of that reference. A reply may fit with the reference it really has.
   */
  | { readonly why: 'budget-reference'; readonly maxBytes: number; readonly reservedBytes: number }
  /** The path journal moved under the reply. */
  | { readonly why: 'journal' }
  | { readonly why: 'failed' }
  | { readonly why: 'action' }
  | { readonly why: 'after' }
  | { readonly why: 'max'; readonly most: number }
  /** A continuation the port does not hold. `overview` is the served name of the overview tool. */
  | { readonly why: 'not-held'; readonly overview: string; readonly cuts: number; readonly continuations: number }
  /** A cut whose journal was replaced after it was opened. */
  | { readonly why: 'stale-cut'; readonly overview: string }
  /** One event that no page can carry. */
  | { readonly why: 'row'; readonly index: number; readonly pageBytes: number };

/** What a route's argument check hands back in place of a request. */
export interface Refused {
  readonly refused: Cause;
}

const BUDGET_ADVICE =
  'A reply names in `omitted` every part it does not carry, each part that `of` does not ask for too, and each name costs bytes, ' +
  'so asking for fewer parts can make a reply larger: a request without `of` can carry a small part in place of naming it. ' +
  'Only the host can raise the budget (`overviewMaxBytes`).';
const newCut = (overview: string): string => `Open a new cut with ${overview} { "of": ["paths"] }.`;
const key = (name: string | symbol): string => (typeof name === 'string' ? quoted(name) : 'a symbol key');

/** One plain sentence or two: the cause, and what the caller can do. True for every input that reaches it. */
export function refusalSentence(cause: Cause): string {
  switch (cause.why) {
    case 'context':
      return 'The call context the host passed with this call is not a call identity: it must be one object whose `toolCallId` is a string ' +
        'that is not blank (empty or only white space), and whose `runId`, unless it is absent or undefined, is such a string too. Only the host can correct it.';
    case 'arguments':
      return 'The arguments could not be read as one plain object of plain values. Send JSON data, for example {}.';
    case 'unlisted': {
      const shown = listed(cause.keys.map(key));
      const named = cause.keys.length === 1 ? `the argument ${shown}` : `the arguments ${shown}`;
      return `This call does not take ${named}. It takes only: ${cause.takes.join(', ')}. Send it again without ${cause.keys.length === 1 ? 'it' : 'them'}.`;
    }
    case 'since':
      return `The argument \`since\` must be a plain string of at most ${cause.maxLength} UTF-16 code units: no position an overview of this library issues (\`basis.readPosition\`) is longer, ` +
        'so a longer string names no answer this port holds. Send it again with such a string, or without `since`.';
    case 'of':
      return `The argument \`of\` must be a plain list of part names. The parts are: ${partNamesOf(cause.added)}.`;
    case 'part':
      return `The argument \`of\` names ${quoted(cause.sent)}, which is not a part. The parts are: ${partNamesOf(cause.added)}.`;
    case 'budget':
      return `No reply to this request fits this port's reply budget of ${cause.maxBytes} bytes. ${BUDGET_ADVICE}`;
    case 'budget-reference':
      return `No reply to this request fits this port's reply budget of ${cause.maxBytes} bytes once ${cause.reservedBytes} bytes are kept free ` +
        'for the path-event reference at its widest (the port keeps them free so that the number of path events never changes whether a reply is served). ' +
        BUDGET_ADVICE;
    case 'journal':
      return 'The path journal was being changed or was replaced while this reply was made, so no cut was opened. Ask again.';
    case 'failed':
      return 'An error stopped this reply from being made, and nothing was served. Ask again; if it fails again, only the host can find out why.';
    case 'action':
      return 'No plain `action` value could be read from the arguments. Send one plain object that names an action, for example { "action": "list" }.';
    case 'after':
      return 'The argument `after` must be a continuation this port issued: the 36 characters of `pathEventsPage.after` in an overview, or of `next` in a page.';
    case 'max':
      return `The argument \`max\` must be a whole number from 1 to ${cause.most}. Send it again with such a number, or without \`max\`.`;
    case 'not-held':
      return 'This port does not hold that continuation. Either it was never issued here, or it was dropped since: ' +
        `a port keeps its ${cause.cuts} newest cuts and the ${cause.continuations} newest continuations of each, and drops them all when its grant changes. ` +
        newCut(cause.overview);
    case 'stale-cut':
      return `The path journal was replaced after this cut was opened, so the cut cannot be read any further. ${newCut(cause.overview)}`;
    case 'row':
      return `The event at index ${cause.index} of this cut is too large for one page of ${cause.pageBytes} bytes, so paging this cut cannot go past it, whatever \`max\` is. ` +
        'Only the host can read that event, from the session itself.';
  }
}
