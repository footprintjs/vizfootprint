import { type ChannelClass, type RankContext, CHANNEL_CLASSES } from '../types.js';
import type { ColumnFacet } from '../../data/types.js';
import { nameRecord } from '../../data/rowRecord.js';

/**
 * One preference, as data.
 *
 * `channels` / `class` say WHERE the rule speaks — by channel name, or by the
 * plane's own channel classes — and a rule that names neither speaks about
 * every channel. `when` says WHICH column it names, over the facet the plane
 * resolved (and the channel, for a rule that is about the two of them
 * together, and the chart kind's requirement for that channel when the
 * ranking was handed one — {@link RankContext}). `because` is the sentence, with the same `{slot}` markers the
 * refusal sentences use: `{column}` `{channel}` `{type}` `{role}` `{scale}`.
 */
export interface RankingRule {
  readonly id: string;
  /** The channels this rule speaks about, by name. */
  readonly channels?: readonly string[];
  /** …or by class (`magnitude`, `category`). Read only when `channels` is absent. */
  readonly class?: ChannelClass;
  /** True when this rule names the column. */
  readonly when: (facet: ColumnFacet, channel: string, context?: RankContext) => boolean;
  /**
   * `first` — offered ahead of the columns no rule named; `last` — after them;
   * `end` — after every column a `last` rule placed too. `end` exists because a
   * rule's POSITION says who speaks first, and a column that shows nothing as a
   * chart (one value, all-different text) must be named before any preference
   * can claim it and still be offered after a demoted identifier.
   */
  readonly place: 'first' | 'last' | 'end';
  /** Why it sits where it sits. Slots: {column} {channel} {type} {role} {scale} {cardinality} {nonMissing} {rows} {better} {origin} {group}. */
  readonly because: string;
}

/**
 * The names a column carries when it simply IS the channel.
 *
 * This is the one place the policy reads a NAME rather than a facet, and where
 * it sits took an argument. It is below what the data and the declarations say
 * about a column's TYPE (a date belongs on an ordered axis) and about a MEASURE
 * on a magnitude — those are facts. It is ABOVE "a dimension on a category",
 * because nearly every discrete column is a dimension, and `jurisdiction` on a
 * map's `region` is the more specific evidence: somebody called the column
 * that. Order it the other way and a map of NNDSS is offered `disease` for its
 * geography, which is what sent this rule up the list.
 */
export const CHANNEL_NAMES: Readonly<Record<string, ReadonlySet<string>>> = Object.freeze(Object.assign(nameRecord<ReadonlySet<string>>(), {
  x: new Set(['x', 'time', 'date', 'when', 'week', 'month', 'year']),
  y: new Set(['y', 'value', 'count', 'total']),
  size: new Set(['size', 'count', 'n', 'weight']),
  color: new Set(['color', 'colour', 'group', 'series']),
  region: new Set(['region', 'state', 'country', 'jurisdiction', 'area']),
}));

/** The chart kinds a scatter goes by: `point` is its VL/Mosaic name (`../requirements.ts`). */
const SCATTER_KINDS: ReadonlySet<string> = new Set(['scatter', 'point']);

/** A column with a value in fewer than this share of the rows is SPARSE, and is offered after every column that covers the rows. */
export const SPARSE_SHARE = 0.5;

/** A text column whose distinct values are at least this share of the cells holding one is NEARLY ALL DIFFERENT… */
export const DISTINCT_SHARE = 0.9;

/** …once at least this many cells hold a value: a few cells prove nothing about whether values repeat. */
export const DISTINCT_AT_LEAST = 10;

/**
 * True when a text column's values are nearly all different: at least
 * {@link DISTINCT_AT_LEAST} cells hold a value and at least
 * {@link DISTINCT_SHARE} of them are distinct — a row name, an id written as
 * text, a note per row. Both counts are needed; a count nobody gave says
 * nothing. The ranking and the chart proposer read this one test.
 */
export function nearlyAllDifferent(facet: Pick<ColumnFacet, 'type' | 'scale' | 'cardinality' | 'nonMissing'>): boolean {
  return (
    facet.type === 'string' &&
    facet.scale === 'discrete' &&
    facet.cardinality !== undefined &&
    facet.nonMissing !== undefined &&
    facet.nonMissing >= DISTINCT_AT_LEAST &&
    facet.cardinality >= DISTINCT_SHARE * facet.nonMissing
  );
}

/**
 * The axes that GROUP rows, by chart kind: a box plot's x draws one box per
 * value, a summary of the rows that share it. Every other axis in the
 * requirement tables places marks — a bar's x beside its y is one bar per
 * named row, a labelled list a reader can still compare.
 */
export const GROUPING_AXES: Readonly<Record<string, readonly string[]>> = Object.freeze(Object.assign(nameRecord<readonly string[]>(), { boxplot: ['x'] }));

/**
 * True when a channel GROUPS rows by value: its requirement in force is
 * `discrete` and it is a hue, a shape, a panel, a category, a bar's group, or
 * an axis {@link GROUPING_AXES} names for the chart kind — a mark, a box or a
 * panel per distinct value. A column whose values are nearly all different
 * gives every row its own group there, which groups nothing.
 */
export function groupsRows(channel: string, context?: RankContext): boolean {
  if (context?.requirement?.scale !== 'discrete') return false;
  return CHANNEL_CLASSES.category.has(channel) || channel === 'group' || (GROUPING_AXES[context.chartKind]?.includes(channel) ?? false);
}

/**
 * THE ONE ANSWER for a row name on a channel: true when the channel groups
 * rows ({@link groupsRows}) and the column's values are nearly all different
 * ({@link nearlyAllDifferent}). The ranking's `a-row-name-groups-nothing`
 * rule names the column with it, and the chart proposer drops the column with
 * it — the same inputs, so the sentence and the offer cannot disagree.
 */
export function rowNameGroupsNothing(facet: Pick<ColumnFacet, 'type' | 'scale' | 'cardinality' | 'nonMissing'>, channel: string, context?: RankContext): boolean {
  return groupsRows(channel, context) && nearlyAllDifferent(facet);
}

/**
 * True when the observed-against-predicted plot can be drawn here: a scatter
 * (`scatter`, `point`) whose fitting columns declare BOTH a prediction and a
 * measurement ({@link RankContext.origins}). Without both there is no pair, so
 * the origin rules neither move a column nor name a partner.
 */
export function pairsObservedWithPredicted(context?: RankContext): boolean {
  const origins = context?.origins ?? [];
  return context !== undefined && SCATTER_KINDS.has(context.chartKind) && origins.includes('predicted') && origins.includes('measured');
}
