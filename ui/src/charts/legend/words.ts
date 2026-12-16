/**
 * THE WORDS OF A LEGEND THAT COUNTS. The counts are said in the highlighted
 * part's own words (`../share` · `shareLabel`, `countWords`), so an entry and
 * a bar say "3 of 12" and "3 of 12 … highlighted" the same way, and an entry's
 * accessible name follows the bar's pattern (`select East (3 of 12 points highlighted)`).
 */
import { numberText } from '../../primitives/amount.js';
import { countWords, shareLabel, totalText, type CountNoun, type Share } from '../share/index.js';
import type { GroupCount, GroupsLeft } from './counts.js';

/** The count an entry shows: the total alone with no live selection, `n of m` (or `? of m`) under one. */
export function countLabel(share: Share, total: number): string {
  return share.state === 'none' ? totalText(total) : shareLabel(share);
}

/** An entry's visible words: its name and its count. */
export function entryText(name: string, share: Share, total: number): string {
  return `${name} · ${countLabel(share, total)}`;
}

/**
 * The words an entry is laid out by: its name with the longest count it can show (`m of m`), so the
 * legend keeps its rows, and the plot its place, when a selection arrives or leaves.
 */
export function entryRoom(name: string, total: number): string {
  return `${name} · ${totalText(total)} of ${totalText(total)}`;
}

/** The last entry's name for the groups past the bound. */
export function moreName(more: GroupsLeft): string {
  return `and ${numberText(more.names.length)} more`;
}

/** An entry's accessible name: the bar's pattern when a press selects it, its name and count otherwise. `excluded` = the group is a member of the view's own exclude-set. */
export function entryName(count: GroupCount, noun: CountNoun, press: boolean, excluded = false): string {
  const said = `${count.group} (${countWords(count.share, count.total, noun)})`;
  return press ? `select ${said}${excluded ? ' — excluded' : ''}` : said;
}

/** The last entry's accessible name: how many groups it stands for, and their rows. */
export function moreWords(more: GroupsLeft, noun: CountNoun): string {
  return `${moreName(more)} ${more.names.length === 1 ? 'group' : 'groups'} (${countWords(more.share, more.total, noun)})`;
}

/** A list of two or more in words: `a and b`, `a, b and c`. */
function listed(names: readonly string[]): string {
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`;
}

/**
 * A COLOUR TWO GROUPS SHARE IS SAID, NOT HIDDEN: one sentence per colour that
 * stands for more than one group (a chart with more groups than colours, or a
 * chart given no colours at all), naming the groups in their order. A group
 * cut into the last entry is counted, not named, unless every group of its
 * colour was cut: then the first of them is named, so two colours never read
 * as one sentence ("b and 1 more", "d and 1 more"). No sentence when every
 * group has a colour of its own.
 */
export function sharedColours(groups: readonly string[], inkOf: (group: string) => string, shown: number): readonly string[] {
  const byInk = new Map<string, string[]>();
  for (const group of groups) {
    const ink = inkOf(group);
    const same = byInk.get(ink);
    if (same === undefined) byInk.set(ink, [group]);
    else same.push(group);
  }
  const named = new Set(groups.slice(0, shown));
  return [...byInk.values()].filter((same) => same.length > 1).map((same) => {
    if (same.length === groups.length) return `all ${numberText(groups.length)} groups share one colour`;
    const entered = same.filter((group) => named.has(group));
    const names = entered.length > 0 ? entered : same.slice(0, 1);
    const cut = same.length - names.length;
    return `${listed(cut === 0 ? names : [...names, `${numberText(cut)} more`])} share one colour`;
  });
}
