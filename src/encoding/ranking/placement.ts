import { type RankingRule, SPARSE_SHARE } from './rules.js';
import { CHANNEL_CLASSES, type RankContext, type Recommender, type Fit } from '../types.js';
import type { ColumnFacet } from '../../data/types.js';
import { RANKING_POLICY, DEFAULT_RANKING_REASON } from './policy.js';
import { fill } from '../sentences.js';

/**
 * The words a declared direction is said in, on every reason for its column.
 * `{better}` `{column}`. It moves nothing, and it says so.
 */
export const READING_SENTENCES = Object.freeze({
  better: '{better} values of "{column}" are better, as declared — that says which way to read the chart, and it did not move the column',
});

/** Where a column was placed for a channel, and by whom. */
export interface Placement {
  /** The id of the rule that named it, or `null` when none did. */
  readonly rule: string | null;
  /** Lower is offered first: negative is a preference, 0 is the default, positive is a demotion. */
  readonly rank: number;
  /** The sentence — the rule's own, or the default's. */
  readonly reason: string;
}

/** True when the rule speaks about this channel. A rule naming neither `channels` nor `class` speaks about every one. */
function speaksAbout(rule: RankingRule, channel: string): boolean {
  if (rule.channels !== undefined) return rule.channels.includes(channel);
  if (rule.class !== undefined) return CHANNEL_CLASSES[rule.class].has(channel);
  return true;
}

/**
 * Place one column on one channel: the first rule that speaks about the channel
 * and names the column, or the default.
 *
 * The arithmetic is the three bands stated in the header: a preference at
 * position `i` of an `n`-rule policy ranks `i - n` (so it is negative, and
 * earlier rules rank lower), the default ranks 0, and a demotion ranks `i + 1`
 * (positive, and earlier rules still rank lower).
 */
export function placeIn(facet: ColumnFacet, channel: string, rules: readonly RankingRule[] = RANKING_POLICY, context?: RankContext): Placement {
  const slots = {
    column: facet.field,
    channel,
    type: facet.type,
    role: facet.role,
    scale: facet.scale,
    cardinality: countText(facet.cardinality),
    nonMissing: countText(facet.nonMissing),
    rows: countText(facet.rows),
    better: facet.better,
    origin: facet.origin,
    group: facet.group,
  };
  const at = rules.findIndex((rule) => speaksAbout(rule, channel) && rule.when(facet, channel, context));
  if (at === -1) return { rule: null, rank: 0, reason: fill(DEFAULT_RANKING_REASON, slots) };
  const rule = rules[at]!;
  return { rule: rule.id, rank: rankOf(rule.place, at, rules.length), reason: fill(rule.because, slots) };
}

/** A count as a slot — absent stays absent, so `fill` leaves the marker visible rather than printing "undefined". */
function countText(count: number | undefined): string | undefined {
  return count === undefined ? undefined : String(count);
}

/** The bands' arithmetic: a preference is negative, a `last` demotion is 1…n, an `end` demotion is past n. Earlier rules rank lower in every band. */
function rankOf(place: RankingRule['place'], at: number, n: number): number {
  if (place === 'first') return at - n;
  if (place === 'last') return at + 1;
  return n + 1 + at;
}

/**
 * The words coverage is told in. `{column}` `{nonMissing}` `{rows}`.
 *
 * A reason names the fact that DECIDED a column's place, and nothing else. So
 * coverage speaks only where it moved a column — behind every column that
 * covers the rows. A count nobody gave decided nothing, and a column that
 * covers the rows was placed by its rule, so neither adds a word.
 */
export const COVERAGE_SENTENCES = Object.freeze({
  sparse: 'only {nonMissing} of {rows} rows have a value, fewer than half, so "{column}" is offered after every column that covers the rows',
  empty: 'no row of "{column}" has a value, so it is offered after every column that has one',
});

/** How much of the table a column covers, as the policy reads it: `after` is true when coverage sends it behind every covering column, and then `clause` says why. */
export interface Coverage {
  readonly after: boolean;
  /** The clause that says what was read — present exactly when `after` is. */
  readonly clause?: string;
}

/**
 * Read a facet's coverage: `nonMissing` against `rows`. Nothing is assumed —
 * a count nobody gave decides nothing. A column with no value at all is behind
 * every column even without a row count: no row holds a value, whatever the
 * total.
 */
export function coverageOf(facet: ColumnFacet): Coverage {
  const say = (template: string): string => fill(template, { column: facet.field, nonMissing: countText(facet.nonMissing), rows: countText(facet.rows) });
  if (facet.nonMissing === 0) return { after: true, clause: say(COVERAGE_SENTENCES.empty) };
  if (facet.nonMissing === undefined || facet.rows === undefined) return { after: false };
  if (facet.nonMissing < SPARSE_SHARE * facet.rows) return { after: true, clause: say(COVERAGE_SENTENCES.sparse) };
  return { after: false };
}

/** The reading clause for a column that declares which way is better, or undefined when it declares none. */
function readingOf(facet: ColumnFacet): string | undefined {
  return facet.better === undefined ? undefined : fill(READING_SENTENCES.better, { better: facet.better, column: facet.field });
}

/**
 * The `Recommender` the plane ships: it orders the columns that fit a channel
 * by {@link RANKING_POLICY} (or by a policy handed in), and stamps each `Fit`
 * with the sentence that placed it.
 *
 * ```ts
 * whatFits({ columns, absence, chartKind: 'line', channels: ['x'], ports: { recommender: policyRecommender() } })['x'];
 * // [ { field: 't', ok: true, reason: '"t" is a date and x is an ordered axis — …' },
 * //   { field: 'cases', ok: true, reason: '"cases" is a declared measure, and x carries a magnitude' }, … ]
 * ```
 *
 * The order is coverage first ({@link coverageOf}: a column that covers the
 * rows, or whose count was not given, ahead of a sparse or empty one), then the
 * rule's rank. The reason is the rule's sentence, then — for a column coverage
 * sent behind — the coverage clause, then — for a column that declares which
 * way is better — {@link READING_SENTENCES}, joined by "; ". Columns placed equally keep the order they arrived in — the
 * table's own — because a sort that reshuffles what it has nothing to say about
 * is a preference nobody declared.
 */
export function policyRecommender(rules: readonly RankingRule[] = RANKING_POLICY): Recommender {
  return {
    rank(channel: string, fits: readonly Fit[], facets: readonly ColumnFacet[], context?: RankContext): readonly Fit[] {
      const byField = new Map(facets.map((facet) => [facet.field, facet] as const));
      return fits
        .map((fit) => {
          // A fit whose column the caller never described is a column no rule can
          // name: it is placed as an untyped facet, which is the default band.
          const facet = byField.get(fit.field) ?? { field: fit.field, type: 'unknown' as const };
          return { fit, facet, placed: placeIn(facet, channel, rules, context), coverage: coverageOf(facet) };
        })
        .sort((a, b) => Number(a.coverage.after) - Number(b.coverage.after) || a.placed.rank - b.placed.rank)
        .map(({ fit, placed, coverage, facet }) => ({ ...fit, reason: [placed.reason, coverage.clause, readingOf(facet)].filter((part) => part !== undefined).join('; ') }));
    },
  };
}
