/**
 * THE WORDS for a highlighted part, built once for every chart that says them.
 * "Highlighted", never "selected": a bar and a bin already say "selected" for
 * their own pressed state, and the count does not always come from a selection.
 */
import { numberText, unitSign, withUnit } from '../../primitives/amount.js';
import { fitsBand, VALUE_CHAR_PX } from '../tickFit.js';
import { countText, type Share, type Shares } from './rule.js';

/** A mark's total as words: exactly the text the chart writes for it without a highlight, so a total never changes its text when a highlight goes live. */
export function totalText(total: unknown): string {
  return typeof total === 'number' ? numberText(total) : String(total);
}

/** A known part as words: the total's own text when the part is full, else the count (`countText`). */
function partText(share: Extract<Share, { state: 'known' }>): string {
  return share.part === share.total ? totalText(share.total) : countText(share.part);
}

/** The visible label of a mark with a share: `1 of 3`, or `? of 3` when the part is not known. */
export function shareLabel(share: Exclude<Share, { state: 'none' }>): string {
  return `${share.state === 'known' ? partText(share) : '?'} of ${totalText(share.total)}`;
}

/** A unit word that agrees with its count: the singular for a total of exactly one, the plural otherwise. */
export interface CountNoun {
  readonly one: string;
  readonly many: string;
}

/**
 * A mark's count for its accessible name and its tooltip. With no share it is
 * the total as the chart has always written it (`3`, `2 rows`); with one,
 * `1 of 3 highlighted` or `3, highlighted part not known`. `noun` is the
 * chart's own unit word, when it has one (`1 of 2 rows highlighted`): a word
 * is said as given, a {@link CountNoun} agrees with the total (`1 point`,
 * `0 of 1 point highlighted`, `2 points`), and a sign stands against its
 * number (`13.3%`, `withUnit`).
 */
export function countWords(share: Share, total: unknown, noun?: string | CountNoun): string {
  const whole = share.state === 'none' ? total : share.total;
  const word = noun === undefined || typeof noun === 'string' ? noun : whole === 1 ? noun.one : noun.many;
  if (share.state === 'none') return withUnit(totalText(total), word);
  if (share.state === 'known') return `${withUnit(shareLabel(share), word)} highlighted`;
  return `${withUnit(totalText(share.total), word)}, highlighted part not known`;
}

/** What a tooltip that names no count gains while a mark has a share: ` · 1 of 3 highlighted`. Empty with no share. */
export function shareTip(share: Share, unit?: string): string {
  return share.state === 'none' ? '' : ` · ${countWords(share, share.total, unit)}`;
}

/**
 * The one counted sentence a chart owes IN ITS ACCESSIBLE NAME when some mark's part is not known (none
 * when every part is known). In the name, because a reader who cannot scan the marks at once has no other
 * way to learn how many say `?`. Not drawn: each such mark already shows `? of T` and its hatch, and
 * a chart has no row of its own for a note (the note line is the tallest mark's label line).
 */
export function unknownInName(shares: Shares, noun: readonly [one: string, many: string]): readonly string[] {
  if (shares.unknown === 0) return [];
  return [`highlighted part not known for ${numberText(shares.unknown)} of ${numberText(shares.marks)} ${shares.marks === 1 ? noun[0] : noun[1]}`];
}

/**
 * THE FIT RULE: the visible `N of T` for each slot, or `undefined` = draw what
 * the chart draws without a highlight. All or nothing: when any one label does
 * not fit its own slot, every mark keeps its ordinary total, because a chart
 * that wrote `1 of 3` over some marks and a bare `9` over others would be read
 * as "nothing is known about the nine". The fit is the value label's own
 * (`fitsBand` at `VALUE_CHAR_PX`, `../tickFit.ts`), its unit's sign included
 * (`1 of 3%`, `unitSign`).
 */
export function shareLabels(shares: readonly Share[], slotWidths: readonly number[], unit?: string): readonly (string | undefined)[] {
  const labels = shares.map((share) => (share.state === 'none' ? undefined : `${shareLabel(share)}${unitSign(unit)}`));
  const fit = labels.every((label, i) => label === undefined || fitsBand(label, slotWidths[i]!, VALUE_CHAR_PX));
  return fit ? labels : labels.map(() => undefined);
}
