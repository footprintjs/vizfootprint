/**
 * THE RAIL'S WORDS — what the time bar says about a step, the step in view and
 * how far it is from now. Every fact comes from the model (`model.ts`); these
 * functions only choose the words. No React.
 */
import type { ExploreModel, RailBar, StepWriter } from '../history/model.js';
import { RAIL_PAGE } from './railKeys.js';

/** Who wrote a step, said in words. A writer the record does not name is said to be unrecorded, never a person. */
export function writerWords(writer: StepWriter): string {
  switch (writer) {
    case 'person':
      return 'by a person';
    case 'agent':
      return 'by an agent';
    case 'system':
      return 'by the system';
    case 'unknown':
      return 'writer not recorded';
  }
}

const bookmarkWords = (bar: RailBar): string => (bar.bookmarkNames.length === 0 ? '' : `, bookmarked ${bar.bookmarkNames.map((n) => `“${n}”`).join(', ')}`);

/** The visible step a hidden one is said by: the last one before it, or the first one when none is. */
const besideGap = (gap: number): { readonly side: 'After' | 'Before'; readonly step: string } =>
  gap > 0 ? { side: 'After', step: String(gap) } : { side: 'Before', step: '1' };

/** The step in view, in the two words the bar has room for; “of 7” follows them. */
export function stepPlaceWords(explore: ExploreModel): string {
  if (explore.at !== null) return `Step ${String(explore.at)}`;
  if (explore.cursorGap === undefined) return 'No step';
  const { side, step } = besideGap(explore.cursorGap);
  return `${side} ${step}`;
}

/** The slider's `aria-valuetext`: where the step in view stands and what it was. */
export function stepValueText(explore: ExploreModel): string {
  const bar = explore.at === null ? undefined : explore.bars[explore.at - 1];
  if (explore.cursorGap !== undefined) {
    const count = explore.bars.length;
    const { side, step } = besideGap(explore.cursorGap);
    return `${count === 0 ? '' : `${side} step ${step} of ${String(count)}. `}The current step is hidden on this rail`;
  }
  if (bar === undefined) return explore.coverage.cursorMissing ? 'No step in view: the cursor is not among the recorded steps' : 'No step in view';
  return `Step ${String(bar.position)} of ${String(bar.of)}, ${writerWords(bar.writer)}: ${bar.label}${bookmarkWords(bar)}${bar.head && !explore.wordsAhead ? ', now' : ''}`;
}

/** One tick's hover text. */
export function tickTitle(bar: RailBar): string {
  const intent = bar.intent !== undefined ? ` · ${bar.intent}` : '';
  const flags = bar.bookmarkNames.length === 0 ? '' : ` · ⚑ ${bar.bookmarkNames.join(', ')}`;
  return `Step ${String(bar.position)} · ${writerWords(bar.writer)} · #${bar.id} ${bar.label}${intent}${flags}${bar.head ? ' · now' : ''}`;
}

/** A bookmark flag's hover text: the step, and the names given at it. A name may mark words written there, so no commit is named. */
export function flagTitle(bar: RailBar): string {
  return `Bookmarked at step ${String(bar.position)}: ${bar.bookmarkNames.map((name) => `“${name}”`).join(', ')}`;
}

/**
 * How far the step in view is behind now, in a few words, or null when the
 * session does not say it is in the past. The count is said only when the
 * model could count it on this rail; otherwise the words say no number.
 */
export function whereWords(explore: ExploreModel, viewingPast: boolean): string | null {
  if (!viewingPast) return null;
  const { behind } = explore;
  return behind !== null && behind > 0 ? `${String(behind)} step${behind === 1 ? '' : 's'} behind now` : 'Viewing the past';
}

/** Why Present is off, or null when there is a bookmark to present. */
export function presentOffWords(stops: number, elsewhere: number): string | null {
  if (stops > 0) return null;
  return elsewhere > 0 ? 'Your bookmarks are on another path: switch to it to present them.' : 'Name a bookmark first: the bookmarks are the slides.';
}

/** How the rail's keys work, said once and kept out of the rail's own name so it is not read on every entry. */
export const RAIL_KEYS_HINT = `Left or Down goes back one step, Right or Up goes forward one step, Page Up and Page Down ${String(RAIL_PAGE)} steps, Home and End to the first and the last step.`;
