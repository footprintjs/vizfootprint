/**
 * THE POINTER'S SENTENCES, in one place. Each names what was shown and what
 * happened, so a host can put it in its record or its live region as it is.
 * Outside text (a selector, a value) is quoted by the library's one rule.
 */
import { questionWords } from '../contract/locate.js';
import { quote } from 'vizfootprint/def';
import type { PointerTarget } from './types.js';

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
  overtaken: (target: PointerTarget): string => `Another act took the pointer over before the act on ${targetWords(target)} landed: nothing landed.`,
  disposed: (target: PointerTarget): string => `The pointer is disposed: nothing was shown for ${targetWords(target)}, and nothing landed.`,
  waiting: (target: PointerTarget): string => `${targetWords(target)}: waiting there, not pressed.`,
  waitStopped: (target: PointerTarget): string => `Stopped on the way to ${targetWords(target)}: nothing more was drawn.`,
  waitOvertaken: (target: PointerTarget): string => `Another act took the pointer over on the way to ${targetWords(target)}: nothing more was drawn.`,
  shown: (target: PointerTarget): string => `${targetWords(target)} is highlighted at its place on screen.`,
  pointStopped: (target: PointerTarget): string => `Stopped before ${targetWords(target)} was highlighted: nothing more was drawn.`,
  pointOvertaken: (target: PointerTarget): string => `Another act took the pointer over before ${targetWords(target)} was highlighted: nothing more was drawn.`,
};
