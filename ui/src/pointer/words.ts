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

export const said = {
  pressed: (target: PointerTarget): string => `${targetWords(target)} was shown at its place on screen.`,
  noElement: (target: PointerTarget & { readonly on: 'element' }): string => `${targetWords(target)} has no place on screen: no element matches it.`,
  noChart: (target: PointerTarget & { readonly on: 'chart' }): string => `${targetWords(target)} has no place on screen: no element matches the chart's selector ${quote(target.element)}.`,
  noRoom: (target: PointerTarget): string => `${targetWords(target)} has no place on screen: its element takes no room on the page.`,
  unseen: (target: PointerTarget, why: Unseen): string => `${targetWords(target)} cannot be seen on screen, even brought into view: ${UNSEEN[why]}.`,
  moved: (target: PointerTarget): string => `${targetWords(target)} moved, went or was covered before the press, so nothing was pressed.`,
  stopped: (target: PointerTarget): string => `Stopped before the press: ${targetWords(target)} was not pressed, and nothing landed.`,
  overtaken: (target: PointerTarget): string => `Another act took the pointer over before the press: ${targetWords(target)} was not pressed, and nothing landed.`,
  waiting: (target: PointerTarget): string => `${targetWords(target)}: waiting there, not pressed.`,
  waitOvertaken: (target: PointerTarget): string => `Another act took the pointer over on the way to ${targetWords(target)}: nothing was drawn.`,
  shown: (target: PointerTarget): string => `${targetWords(target)} is highlighted at its place on screen.`,
};
