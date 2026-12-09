/**
 * THE POINTER'S SENTENCES, in one place. Each names what was shown and what
 * happened, so a host can put it in its record or its live region as it is.
 * Outside text (a selector, a value) is quoted by the library's one rule.
 */
import { questionWords } from '../contract/locate.js';
import { quote } from 'vizfootprint/def';
import type { PlayStatus, PointerTarget } from './types.js';

/** The target in words: `the x range 1 to 2 of "price"`, `the control "[data-step=\"back\"]"`. */
export function targetWords(target: PointerTarget): string {
  return target.on === 'chart' ? questionWords(target.question) : `the control ${quote(target.selector)}`;
}

/** Why a place that was found cannot be pressed: outside the window, covered, not in the page, or the page cannot tell. */
export type Unseen = 'outside-window' | 'covered' | 'not-in-page' | 'unknown';

const UNSEEN: Readonly<Record<Unseen, string>> = {
  'outside-window': 'it lies outside the window',
  'not-in-page': 'its element is not in the page',
  covered: 'another element covers it',
  unknown: 'the page cannot tell whether it can be seen there',
};

/** A word with its indefinite article, by the written rule: `an` before a vowel letter, `a` before any other (`an annotate`, `a link`). */
export function withArticle(word: string): string {
  return `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;
}

/** The words a look at a mark shows beside the arrow: `pointing at "Party" on "category"`. */
export function lookWords(field: string, value: unknown): string {
  return `pointing at ${typeof value === 'string' ? quote(value) : String(value)} on ${quote(field)}`;
}

export const said = {
  pressed: (target: PointerTarget): string => `The arrow performed the act on ${targetWords(target)} at its place on screen.`,
  shownInPlay: (target: PointerTarget): string => `${targetWords(target)} was highlighted at its place on screen, with no gesture.`,
  noElement: (target: PointerTarget & { readonly on: 'element' }): string => `${targetWords(target)} has no place on screen: no element matches it.`,
  noChart: (target: PointerTarget & { readonly on: 'chart' }): string => `${targetWords(target)} has no place on screen: no element matches the chart's selector ${quote(target.element)}.`,
  noRoom: (target: PointerTarget): string => `${targetWords(target)} has no place on screen: its element takes no room on the page.`,
  noPage: (target: PointerTarget): string => `${targetWords(target)} has no place on screen: there is no page to show it on.`,
  unseen: (target: PointerTarget, why: Unseen): string => `${targetWords(target)} cannot be seen on screen, even brought into view: ${UNSEEN[why]}.`,
  moved: (target: PointerTarget): string => `${targetWords(target)} moved, went or was covered before the press, so nothing was pressed.`,
  stopped: (target: PointerTarget): string => `Stopped before the act on ${targetWords(target)} landed: nothing landed.`,
  stoppedWithNoPlace: (): string => 'Stopped before the act landed: it had no place on screen, and nothing landed.',
  stoppedRevealing: (viewId: string): string => `Stopped while the view ${quote(viewId)} was brought on screen: nothing was shown, and nothing landed.`,
  overtaken: (target: PointerTarget): string => `Another act took the pointer over before the act on ${targetWords(target)} landed: nothing landed.`,
  disposed: (target: PointerTarget): string => `The pointer is disposed: nothing was shown for ${targetWords(target)}, and nothing landed.`,
  waiting: (target: PointerTarget): string => `${targetWords(target)}: waiting there, not pressed.`,
  waitStopped: (target: PointerTarget): string => `Stopped on the way to ${targetWords(target)}: nothing more was drawn.`,
  waitOvertaken: (target: PointerTarget): string => `Another act took the pointer over on the way to ${targetWords(target)}: nothing more was drawn.`,
  shown: (target: PointerTarget): string => `${targetWords(target)} is highlighted at its place on screen.`,
  pointStopped: (target: PointerTarget): string => `Stopped before ${targetWords(target)} was highlighted: nothing more was drawn.`,
  pointOvertaken: (target: PointerTarget): string => `Another act took the pointer over before ${targetWords(target)} was highlighted: nothing more was drawn.`,
  lookStopped: (target: PointerTarget): string => `Stopped before the look at ${targetWords(target)} was shown: nothing was shown.`,
  lookOvertaken: (target: PointerTarget): string => `Another act took the pointer over before the look at ${targetWords(target)} was shown: nothing was shown.`,
  lookStoppedWithNoPlace: (): string => 'Stopped before the look was shown: it had no place on screen, and nothing was shown.',
  notReached: (): string => 'Not shown: the call ended before this item.',
  notLit: (): string => 'Not shown: the host could not light the rows this look points at.',
};

/**
 * Why a tool call's act did not land, for the `detail` of its `NOT_LANDED` result: one sentence per end, each
 * saying that nothing was changed. `undefined` is a port's answer this version does not know.
 */
const NOT_LANDED_DETAIL: Readonly<Record<PlayStatus, string>> = {
  pressed: 'The act was performed at its place, but this host does not land an act performed there: nothing was changed.',
  shown: 'The act was highlighted at its place, but this host does not land an act shown that way: nothing was changed.',
  'no-place': 'The act had no place on screen, and this host lands only acts shown at their place: nothing was changed.',
  'not-seen': 'The act\'s place could not be seen on screen, and this host does not land an act there: nothing was changed.',
  moved: 'The act\'s place moved before the press, and this host does not land an act then: nothing was changed.',
  stopped: 'The call was stopped before the act landed: nothing was changed.',
  overtaken: 'Another act took the pointer over before this act landed: nothing was changed.',
};

/** The same ends for a look, which points at a mark and lands no act of its own: each names the look. */
const LOOK_NOT_LANDED_DETAIL: Readonly<Record<PlayStatus, string>> = {
  pressed: 'The look was shown at its place, but this host does not land a call shown that way: nothing was changed.',
  shown: 'The look was shown at its place, but this host does not land a call shown that way: nothing was changed.',
  'no-place': 'The look was not shown at a place on screen, and this host lands only what is shown at its place: nothing was changed.',
  'not-seen': 'The look\'s place could not be seen on screen, and this host does not land a call there: nothing was changed.',
  moved: 'The look\'s place moved before it was shown, and this host does not land a call then: nothing was changed.',
  stopped: 'The call was stopped before the look was shown: nothing was changed.',
  overtaken: 'Another act took the pointer over before this look was shown: nothing was changed.',
};

export function notLandedDetail(status: PlayStatus | undefined, look = false): string {
  if (status === undefined) return 'The port answered in a way this version does not know, so nothing landed: nothing was changed.';
  return (look ? LOOK_NOT_LANDED_DETAIL : NOT_LANDED_DETAIL)[status];
}
