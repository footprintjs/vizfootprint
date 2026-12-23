/**
 * THE POINTER'S SENTENCES, in one place. Each names what was shown and what
 * happened, so a host can put it in its record or its live region as it is.
 * Outside text (a selector, a value) is quoted by the library's one rule.
 */
import { questionWords } from '../contract/locate.js';
import { quote } from 'vizfootprint/def';
import type { ConditionOperator, WalkAsk } from 'vizfootprint/session';
import type { PlayStatus, PointerTarget } from './types.js';

/** The target in words: `the x range 1 to 2 of "price"`, the name a control is given (`the step back button`, `the axis title of "price"`), or, for a control a host names nothing, its selector (`the control "#save"`). */
export function targetWords(target: PointerTarget): string {
  if (target.on === 'chart') return questionWords(target.question);
  return target.name ?? `the control ${quote(target.selector)}`;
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

/**
 * The words a comparison is offered under on the condition panel, for a column of this declared type: the panel's
 * own menu, so the words beside the arrow name the choice a person makes there. The core owns them
 * (`vizfootprint/session` · `conditionWords`); the pointer reads the session as types only, so they are written here
 * and a test holds the two equal for every type and comparison.
 */
export function comparisonWords(is: ConditionOperator, type: string): string {
  if (type === 'date') {
    if (is === 'more-than') return 'after';
    if (is === 'less-than') return 'before';
    if (is === 'equal') return 'on the UTC day';
  }
  return COMPARISON_WORDS[is];
}

const COMPARISON_WORDS: Readonly<Record<ConditionOperator, string>> = {
  'at-least': 'at least',
  'at-most': 'at most',
  'more-than': 'more than',
  'less-than': 'less than',
  between: 'between',
  equal: 'equal to',
  'not-equal': 'not equal to',
  'one-of': 'one of',
};

/** A value in a sentence: a text quoted by the library's rule, anything else as written. */
const valueWords = (value: unknown): string => (typeof value === 'string' ? quote(value) : String(value));

/** The words a look at a mark shows beside the arrow: `pointing at "Party" on "category"`. */
export function lookWords(field: string, value: unknown): string {
  return `pointing at ${valueWords(value)} on ${quote(field)}`;
}

/** What a walk asks for, as the network chart's own titles say it, with the node named: `everything that leads to "bread"`. */
export function walkWords(seed: unknown, walk: WalkAsk | undefined): string {
  const node = valueWords(seed);
  switch (walk?.derivation ?? 'ego') {
    case 'ego': return `the neighbourhood of ${node}${walk?.hops === 2 ? ' two hops out' : ''}`;
    case 'component': return `everything ${node} connects to`;
    case 'upstream': return `everything that leads to ${node}`;
    case 'downstream': return `everything ${node} leads to`;
    case 'path': return `the path from ${node} to ${valueWords(walk!.to)}`;
    // a walk of a later version: the words claim nothing about what it answers
    default: return `a walk from ${node}`;
  }
}

/** The words a look at a whole column shows beside the arrow: `pointing at the column "price"`. */
export function columnLookWords(field: string): string {
  return `pointing at the column ${quote(field)}`;
}

/** The words a look at a whole view shows beside the arrow: `pointing at the view "scatter"`. */
export function viewLookWords(viewId: string): string {
  return `pointing at the view ${quote(viewId)}`;
}

export const said = {
  pressed: (target: PointerTarget): string => `The arrow performed the act on ${targetWords(target)} at its place on screen.`,
  shownInPlay: (target: PointerTarget): string => `${targetWords(target)} was highlighted at its place on screen, with no gesture.`,
  // a named control is said to a person; a bare selector is the host's own to look up
  noElement: (target: PointerTarget & { readonly on: 'element' }): string => `${targetWords(target)} has no place on screen: ${target.name === undefined ? 'no element matches it' : 'it is not on the page'}.`,
  noChart: (target: PointerTarget & { readonly on: 'chart' }): string => `${targetWords(target)} has no place on screen: no element matches the chart's selector ${quote(target.element)}.`,
  off: (target: PointerTarget): string => `${targetWords(target)} cannot be pressed: it is switched off.`,
  noRoom: (target: PointerTarget): string => `${targetWords(target)} has no place on screen: its element takes no room on the page.`,
  noPage: (target: PointerTarget): string => `${targetWords(target)} has no place on screen: there is no page to show it on.`,
  unseen: (target: PointerTarget, why: Unseen): string => `${targetWords(target)} cannot be seen on screen, even brought into view: ${UNSEEN[why]}.`,
  moved: (target: PointerTarget): string => `${targetWords(target)} moved, went or was covered before the press, so nothing was pressed.`,
  stopped: (target: PointerTarget): string => `Stopped before the act on ${targetWords(target)} landed: nothing landed.`,
  stoppedWithNoPlace: (): string => 'Stopped before the act landed: it had no place on screen, and nothing landed.',
  stoppedRevealing: (viewId: string): string => `Stopped while the view ${quote(viewId)} was brought on screen: nothing was shown, and nothing landed.`,
  overtaken: (target: PointerTarget): string => `Another act took the pointer over before the act on ${targetWords(target)} landed: nothing landed.`,
  disposed: (target: PointerTarget): string => `The pointer is disposed: nothing was shown for ${targetWords(target)}, and nothing landed.`,
  disposedWithNoPlace: (): string => 'The pointer is disposed: nothing was shown, and nothing landed.',
  waiting: (target: PointerTarget): string => `${targetWords(target)}: waiting there, not pressed.`,
  waitStopped: (target: PointerTarget): string => `Stopped on the way to ${targetWords(target)}: nothing more was drawn.`,
  waitOvertaken: (target: PointerTarget): string => `Another act took the pointer over on the way to ${targetWords(target)}: nothing more was drawn.`,
  waitingWithNoPlace: (): string => 'Waiting with nothing drawn: there is no place to go to.',
  waitStoppedWithNoPlace: (): string => 'Stopped while waiting with nothing drawn.',
  waitOvertakenWithNoPlace: (): string => 'Another act took the pointer over while it waited with nothing drawn.',
  shown: (target: PointerTarget): string => `${targetWords(target)} is highlighted at its place on screen.`,
  pointStopped: (target: PointerTarget): string => `Stopped before ${targetWords(target)} was highlighted: nothing more was drawn.`,
  pointOvertaken: (target: PointerTarget): string => `Another act took the pointer over before ${targetWords(target)} was highlighted: nothing more was drawn.`,
  lookStopped: (target: PointerTarget): string => `Stopped before the look at ${targetWords(target)} was shown: nothing was shown.`,
  lookOvertaken: (target: PointerTarget): string => `Another act took the pointer over before the look at ${targetWords(target)} was shown: nothing was shown.`,
  lookStoppedWithNoPlace: (): string => 'Stopped before the look was shown: it had no place on screen, and nothing was shown.',
  overtakenWithNoPlace: (): string => 'Another act took the pointer over before the act landed: it had no place on screen, and nothing landed.',
  lookOvertakenWithNoPlace: (): string => 'Another act took the pointer over before the look was shown: it had no place on screen, and nothing was shown.',
  notReached: (): string => 'Not shown: the call ended before this item.',
  notLit: (): string => 'Not shown: the host could not light the rows this look points at.',
  sessionMoved: (target: PointerTarget, rows?: readonly string[]): string => rows !== undefined
    ? 'The session moved before the row pick landed. The pick was stopped and nothing was changed.'
    : `The session moved on before the act on ${targetWords(target)} was performed, so nothing was pressed and nothing landed.`,
  sessionMovedWithNoPlace: (why: string): string => `The session moved on before the act was performed, so nothing landed. ${why}`,
  asking: (target: PointerTarget): string => `Waiting for a yes or a no before the act on ${targetWords(target)}.`,
  askingWithNoPlace: (): string => 'Waiting for a yes or a no before the act, which has no place on screen.',
  nothingShown: (): string => 'This call shows nothing on screen: it was asked with nothing drawn.',
  declined: (target: PointerTarget): string => `Declined: the act on ${targetWords(target)} was not performed, and nothing landed.`,
  declinedWithNoPlace: (): string => 'Declined: the act was not performed, and nothing landed.',
  notAnswered: (why: NoAnswer, target?: PointerTarget): string => `No yes or no came ${target !== undefined ? `for the act on ${targetWords(target)}` : 'for the act'}: ${NO_ANSWER[why]}. Nothing landed.`,
  cannotTellMoved: (target: PointerTarget): string => `${targetWords(target)} was highlighted, not pressed: the port hands no stale check, so it cannot tell whether the session moved since the call was prepared.`,
  sessionNotChecked: (): string => 'The port hands no stale check, so whether the session moved since the call was prepared was not checked before the act landed.',
  yesRecordedNowhere: (): string => 'The yes is recorded nowhere: the port has no place for it (the call lands no commit, or its session has no door for one), so the call landed with no approval.',
};

/** Why no yes or no came for an asked call: the time to answer passed, the host's `ask` threw, it answered neither shape, or it answered for someone other than the person. */
export type NoAnswer = 'time' | 'threw' | 'unreadable' | 'not-the-person';

const NO_ANSWER: Readonly<Record<NoAnswer, string>> = {
  time: 'the time to answer passed',
  threw: 'the question failed with an error',
  unreadable: 'the answer was neither a yes nor a no that could be read',
  'not-the-person': "the answer was not the person's (a yes or a no given here is by `user`)",
};

/** Why a call that was asked did not land, for the `detail` of its `NOT_LANDED` result: each says what was changed and what was recorded. */
export const ASKED_DETAIL = {
  notAnswered: 'No yes or no was given for this call, so it was not landed: nothing was changed, and nothing was recorded.',
  declinedNowhere: 'The call was declined, and the port has no place to record a no (it hands no `decline`, the call lands no commit, or its session has no door for one): nothing was changed, and the no was recorded nowhere.',
  sessionMoved: 'The session moved on after the call was prepared, so the approved act was not performed: nothing was changed, and the yes was recorded nowhere.',
  wrappedElsewhere: 'This call was handed out by another `onScreen`, whose pointer shows it and lands it: this one asks a person before a call lands, and cannot add its question to a call another pointer plays. Nothing was done; hand it the call as the port prepared it, or the tool name.',
  askedTwice: 'This call already has an ask: the port this `onScreen` wraps asks a person before it lands. One call can have one ask, so nobody was asked and nothing was done: give `ask` to one `onScreen` only.',
  oneSource: 'This call is landed with the answer of the person it asks (`ask`), and that answer is its approval: an approval stated at `land` as well is refused. Nothing was done; land it with no approval.',
} as const;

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
