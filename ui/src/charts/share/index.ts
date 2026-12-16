/**
 * share/ — the highlighted part of a mark: the rule (`rule.ts`), the words
 * (`words.ts`) and the drawing (`ShareMark.tsx`). `highlightedParts` is the
 * one call a chart makes; see README.md.
 */
import { sharesOf, type MarkInput, type Share } from './rule.js';
import { shareLabels, unknownInName } from './words.js';

export { countText, namedField, sentCount, shareOf, sharesOf } from './rule.js';
export type { MarkInput, Share, Shares } from './rule.js';
export { countWords, shareLabel, shareLabels, shareTip, totalText, unknownInName, type CountNoun } from './words.js';
export { ShareMark, shareCover, partHeight, CONTEXT_OPACITY, SHARE_INK } from './ShareMark.js';
export { hatchPath, HATCH_GAP } from './hatch.js';
export type { ShareMarkProps } from './ShareMark.js';

/** One mark as a chart hands it over: its input, its total and the pixels its value label may take. */
export interface MarkSlot extends MarkInput {
  readonly slot: number;
}

/** One mark as the chart draws it. */
export interface MarkPart {
  readonly share: Share;
  /** The visible `N of T` (or `? of T`). `undefined` = the total alone, exactly as without a highlight. */
  readonly label: string | undefined;
}

export interface HighlightedParts {
  /** One per slot handed in, in order. */
  readonly parts: readonly MarkPart[];
  /** For the chart's ACCESSIBLE NAME only, never drawn: one counted sentence when some mark's part is not known. */
  readonly inName: readonly string[];
}

/**
 * Everything a chart needs to show its highlighted parts, from what it holds:
 * each slot's input, total and label room (`undefined` = a slot with no mark),
 * the chart's word for a mark (`['bar', 'bars']`) and the unit its marks are
 * measured in, when it has one.
 */
export function highlightedParts(slots: readonly (MarkSlot | undefined)[], noun: readonly [one: string, many: string], unit?: string): HighlightedParts {
  const shares = sharesOf(slots);
  const labels = shareLabels(shares.shares, slots.map((slot) => slot?.slot ?? 0), unit);
  return { parts: shares.shares.map((share, i) => ({ share, label: labels[i] })), inName: unknownInName(shares, noun) };
}
