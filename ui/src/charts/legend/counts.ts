/**
 * WHAT A LEGEND COUNTS — pure, no React. One pass over the marks a chart
 * draws: each group's rows, and under a selection made elsewhere how many of
 * them it keeps. The chart hands over the marks it draws and nothing else, so
 * a legend has no second counting rule: a mark the chart does not draw is not
 * counted, and a count is never written that was not counted here.
 *
 * The part is read by the highlighted-part rule (`../share` · `shareOf`), so
 * "n of m" means here what it means on a bar: a mark the chart could not judge
 * (a point with no source row) makes its group's part not known, never "kept".
 */
import { shareOf, type Share } from '../share/index.js';

/** One drawn mark as the legend counts it. */
export interface LegendMark {
  /** The group it is drawn in: the name its colour stands for. */
  readonly group: string;
  /** Whether a selection made elsewhere keeps it; `undefined` = the chart cannot judge it (no row). Read only while a selection is live. */
  readonly kept?: boolean;
}

/** One group's count: its rows, and the part a live selection keeps (`none` when no selection is live). */
export interface GroupCount {
  readonly group: string;
  readonly total: number;
  readonly share: Share;
}

/** The groups cut into the last entry: how many, their names in order, and their rows counted together. */
export interface GroupsLeft {
  readonly names: readonly string[];
  readonly total: number;
  readonly share: Share;
}

export interface LegendCounts {
  /** Every group in the order its first mark is drawn. */
  readonly groups: readonly GroupCount[];
  /** The groups the legend draws an entry for, in the same order. */
  readonly shown: readonly GroupCount[];
  /** The groups past the bound, said in one last entry; absent when every group has its own. */
  readonly more?: GroupsLeft;
}

/**
 * How many entries a legend draws at most, the last of them "and N more" when
 * the groups do not fit: Vega's `symbolLimit` default, kept by Vega-Lite.
 */
export const LEGEND_LIMIT = 30;

/** The bound a host asked for: a whole number of at least 1; anything else is {@link LEGEND_LIMIT}. */
export function legendLimit(asked: unknown): number {
  return typeof asked === 'number' && Number.isInteger(asked) && asked >= 1 ? asked : LEGEND_LIMIT;
}

const NONE: Share = { state: 'none' };

interface Tally {
  total: number;
  kept: number;
  unjudged: number;
}

/** A tally as a share: none with no live selection; not known when any mark went unjudged; otherwise the kept count of the total. */
function shareOfTally(tally: Tally, live: boolean): Share {
  if (!live) return NONE;
  return tally.unjudged > 0 ? shareOf(undefined, tally.total) : shareOf(tally.kept, tally.total);
}

/**
 * Count the groups of the marks a chart draws, in the order each group's first
 * mark comes, and cut them at `limit` entries the way Vega cuts a symbol
 * legend: past the bound the first `limit - 1` groups keep their entries and
 * the rest share the last one.
 */
export function countGroups(marks: readonly LegendMark[], live: boolean, limit: number): LegendCounts {
  const tallies = new Map<string, Tally>();
  for (const mark of marks) {
    let tally = tallies.get(mark.group);
    if (tally === undefined) {
      tally = { total: 0, kept: 0, unjudged: 0 };
      tallies.set(mark.group, tally);
    }
    tally.total++;
    if (mark.kept === true) tally.kept++;
    else if (mark.kept === undefined) tally.unjudged++;
  }
  const groups = [...tallies].map(([group, tally]) => ({ group, total: tally.total, share: shareOfTally(tally, live) }));
  if (groups.length <= limit) return { groups, shown: groups };
  const cut = [...tallies].slice(limit - 1);
  const left = cut.reduce<Tally>((sum, [, t]) => ({ total: sum.total + t.total, kept: sum.kept + t.kept, unjudged: sum.unjudged + t.unjudged }), { total: 0, kept: 0, unjudged: 0 });
  return { groups, shown: groups.slice(0, limit - 1), more: { names: cut.map(([group]) => group), total: left.total, share: shareOfTally(left, live) } };
}
