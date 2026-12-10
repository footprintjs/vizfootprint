/**
 * THE DEFAULT RECOMMENDER — preferences as DATA, and never as opinions buried
 * in a function.
 *
 * The `Recommender` port has existed since the plane did, and nothing
 * implemented it: `fitsFor` calls it to order the columns that FIT a channel,
 * and with no port passed they came back in the order the table happened to
 * list them. That is not neutral — it is one particular opinion (the CSV
 * author's) presented as no opinion at all.
 *
 * This is the other kind of answer. A policy is an ordered list of RULES, each
 * of them three things a person can read: which channels it speaks about, which
 * column it names (a predicate over the facet), and the SENTENCE saying why.
 * The first rule that speaks about the channel and names the column wins, and
 * every ranked `Fit` carries the sentence of the rule that placed it. A rank
 * without a reason is an opinion wearing a number, and this library does not
 * ship one of those.
 *
 * ## Preferences before demotions, and the default in between
 *
 * A rule either PREFERS a column (`place: 'first'`) or DEMOTES it
 * (`place: 'last'`), and both are stated against the same middle: the columns
 * no rule named at all. So the ordering is three bands —
 *
 *   preferred (in policy order) · named by nobody (in the table's order) · demoted
 *
 * — which is why "an identifier last, wherever one is allowed at all" is
 * expressible without inverting the list, and why a rule's POSITION means "who
 * speaks first" rather than "who is offered first". Both are visible in
 * {@link Placement.rank}: negative is a preference, 0 is the default, positive
 * is a demotion.
 *
 * ## What this never does
 *
 * It never changes MEMBERSHIP. `whatFits` decides who may sit on a channel and
 * this decides only the order they are offered in — one rule for fit, and the
 * recommender is not it. `recommend.test.ts` pins that: the same columns
 * come back, in a different order, with the refusals untouched.
 *
 * ## Coverage comes first, and every reason says what it was
 *
 * Before any rule speaks, {@link policyRecommender} reads how many rows hold a
 * value ({@link coverageOf}): a column with a value in fewer than
 * {@link SPARSE_SHARE} of the rows, or in none, is offered after every column
 * that covers the rows, whatever a rule says about it. Every reason it gives
 * ends with the count it read ("10 of 315 rows have a value"), or says the
 * count was not given — then nothing is assumed and coverage decides nothing.
 *
 * ## What the default reads, exactly
 *
 * The facet's `type`, `scale`, `role` and `field` (the name rule), the three
 * counts `cardinality`, `nonMissing` and `rows`, and two of the three facts a
 * person may declare about a column's meaning:
 *
 *   - `origin` MOVES a column on one chart only, the scatter, and only when
 *     the columns that fit declare BOTH a prediction and a measurement
 *     ({@link RankContext.origins}): the prediction is offered first for x and
 *     the measurement first for y — the observed-against-predicted plot
 *     (observed on y, predicted on x, as Piñeiro et al. 2008 argue and
 *     scikit-learn's `PredictionErrorDisplay` draws it). A table with only one
 *     of the two has no pair, so nothing moves and no partner is named.
 *     Anywhere else provenance says nothing about which channel reads a column
 *     better, so it moves nothing there.
 *   - `better` NEVER moves a column. A direction says which way a reader
 *     should read the values, not which channel shows them better (CompassQL
 *     and Draco rank a channel by what it shows, never by what the value
 *     means). It is SAID: every reason for a column that declares it ends with
 *     {@link READING_SENTENCES}, which says it did not move the column.
 *   - `group` is never read. It names the family a column belongs to (an
 *     "error" column, a "score" column), not a column whose values repeat, so
 *     reading it as a category would claim what nobody declared.
 *
 * `label` and `unit` are not read either. A host's own ranking reads any of
 * them (`policyRecommender(myRules)`, or a `Recommender` of its own).
 */
import { nameRecord } from '../data/rowRecord.js';
import type { ColumnFacet } from '../data/types.js';
import { fill } from './sentences.js';
import { CHANNEL_CLASSES } from './types.js';
import type { ChannelClass, Fit, RankContext, Recommender } from './types.js';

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

/** The chart kinds a scatter goes by: `point` is its VL/Mosaic name (`./requirements.ts`). */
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
function pairsObservedWithPredicted(context?: RankContext): boolean {
  const origins = context?.origins ?? [];
  return context !== undefined && SCATTER_KINDS.has(context.chartKind) && origins.includes('predicted') && origins.includes('measured');
}

/** The sentence for a column no rule named — the default branch, and it says so out loud. */
export const DEFAULT_RANKING_REASON = 'no rule in this policy names "{column}" for {channel} — it is offered among the columns no rule names, in the order the table lists them';

/**
 * THE POLICY THIS LIBRARY SHIPS — twelve rules, in the order they speak.
 *
 * Eleven are facts about facets and `named-for-the-channel` is a fact about
 * spelling; where that one sits is argued at {@link CHANNEL_NAMES}. Four
 * `end` demotions first (one value, a row name on a channel that groups rows,
 * nearly all different text, a declared note), then the preferences, then the
 * identifier's demotion: a rule that PREFERS a column beats
 * the identifier rule that would have demoted it, which is what makes
 * "`jurisdiction` is what a map's region is" survive "an identifier is a list
 * rather than a chart".
 *
 * WHY the first rule speaks before every preference (`one-value-last`): a
 * column whose every value is the same — a spread that is 0.0 in every row —
 * is a number, and continuous, so `an-order-on-an-axis` (or a declared
 * measure's rule) would name it first and offer it AHEAD of the columns that
 * vary. First match wins, so a demotion placed after those preferences would
 * never be reached for the very column it is about. Speaking first, and placed
 * at the `end`, it holds the column below every preferred column, every column
 * no rule names and a demoted identifier too, on every channel: a column that
 * shows no difference is the last thing a chart should be made of. It reads two COUNTS the data gave
 * (`ColumnFacet.cardinality` and `.nonMissing`, neither counting a missing
 * cell — null, undefined, `NaN`, an invalid Date); a facet nobody counted
 * carries none, and the rule says nothing about it — the plane ranks on
 * evidence, never on ignorance. Exactly one distinct value, not "at most one":
 * a column with no value at all is not a column whose rows hold the same value.
 * And at least TWO cells holding it: one row proves nothing about whether a
 * column varies, and without this a one-row table would demote every column
 * and cost a date its place on an axis.
 *
 * WHY the fourth rule exists (`an-order-on-an-axis`): a line's x takes a
 * category since the door and the frame renderer agreed on the band line
 * (`CHART_REQUIREMENTS.line.x`, `./requirements.ts`). Membership widened, so
 * the ORDER had to say where a category sits on an axis — without this rule a
 * bare `region + sales` table is offered a line over the region FIRST, on the
 * table's order alone, with a sentence saying no rule named it. A column that
 * carries an order of its own (a continuous scale: a number or a date not
 * declared discrete) reads along an axis the way a category cannot, so it is
 * preferred there — which is also why a line over a category is offered after
 * the same columns' bar, never ahead of it. It sits below the name rule (a
 * column somebody called `year` is the more specific evidence) and it is a
 * PREFERENCE for the ordered column, not a demotion of the category: a bar's x
 * takes categories only, and demoting every one of them would hang a false
 * "offered after" on the column a bar is made of.
 *
 * WHY the second rule exists (`nearly-all-different-last`): a category is a
 * value that REPEATS — a bar per group, a colour per series. Text whose values
 * are nearly all different (a comment, a description, a name per row) gives a
 * bar of height one per row and labels nobody can read, so it is named before
 * any preference (a declared dimension of free text included) and offered at
 * the end. It reads `cardinality` and `nonMissing` and needs both, and at least
 * {@link DISTINCT_AT_LEAST} cells: ten names in ten rows may be the chart. It
 * speaks ONLY on a category channel: one whose requirement in this chart kind
 * is `scale: 'discrete'` and that does not group rows (a bar's x, a heatmap's
 * x and y; a channel that groups rows is the rule above's). A map's region, a line's x and a
 * network's key need no discrete column, and one row per region, per point or
 * per node is exactly what those charts draw — so a unique `state` keeps its
 * place on a map. With no requirement handed in, the rule does not speak.
 *
 * WHY a row name has a rule of its own where a channel GROUPS rows
 * (`a-row-name-groups-nothing`, {@link rowNameGroupsNothing}): a hue, a
 * shape, a panel, a bar's group or a box plot's x gives each distinct value
 * its own colour, place or box, so a column of nearly all different text
 * there gives nearly every row its own — one colour per row is a label, not a
 * series, and one box per row summarises nothing. It is the same column and
 * the same band as `nearly-all-different-last`, and it speaks first only to
 * say the stronger thing: the chart proposer never proposes it there
 * (`./propose.ts` drops it by the same predicate), the way CompassQL does not
 * enumerate a nominal field past its cardinality caps for colour, facet and
 * shape. On an axis that places marks (a bar's x beside its y) one bar per
 * named row is still a chart — the labelled list a ranked bar is — so there it
 * keeps `nearly-all-different-last` and is proposed last. The ranking never
 * removes it: membership is the validator's, and a person may still bind it.
 *
 * WHY the two origin rules (`a-prediction-on-x`, `a-measurement-on-y`) speak
 * on a scatter only, just after the date rule, and only when the pair exists:
 * a scatter of a declared prediction against a declared measurement is the
 * observed-against-predicted plot, and its convention puts the prediction on x
 * and the observation on y (Piñeiro et al. 2008; scikit-learn's
 * `PredictionErrorDisplay`). A rule about a pair reads the columns that fit
 * ({@link RankContext.origins}) before it moves one toward a partner or names
 * it: with only a measurement, or only a prediction, the sentence would claim
 * a column the table lacks. They speak before the measure rule so a measured
 * measure is offered for y ahead of a predicted one. On any other chart provenance says nothing about which
 * channel reads a column better, so no rule reads it there.
 *
 * WHY `an-order-on-an-axis` skips a declared dimension: a number a person
 * declared a dimension is a label written as a number (a cluster id, a tier, a
 * 0/1 flag), and "it carries an order of its own" would be false of it. The
 * fit side of the same declaration lives in the validator (`./validate.ts` ·
 * `requirementFailure`): a declared dimension takes a channel that needs a
 * discrete column.
 *
 * A host may inspect this, replace it (`policyRecommender(myRules)`) or extend
 * it (`policyRecommender([...RANKING_POLICY.slice(0, 1), mine, ...])`) — it is
 * data, so all three are the same act.
 */
export const RANKING_POLICY: readonly RankingRule[] = Object.freeze([
  {
    id: 'one-value-last',
    when: (facet) => facet.cardinality === 1 && (facet.nonMissing ?? 0) >= 2,
    place: 'end',
    because: 'every row of "{column}" that holds a value holds the same one, so a chart of it shows no difference — it is offered at the end, after the columns a rule prefers, the columns no rule names and the columns a rule offers last',
  },
  {
    id: 'a-row-name-groups-nothing',
    when: (facet, channel, context) => rowNameGroupsNothing(facet, channel, context),
    place: 'end',
    because: '"{column}" holds {cardinality} different values in {nonMissing} cells, so nearly every row would be a {channel} of its own and the {channel} would group nothing — no chart is proposed with it on {channel}; a label or a tooltip may carry it, and here it is offered at the end, after the columns a rule prefers, the columns no rule names and the columns a rule offers last',
  },
  {
    id: 'nearly-all-different-last',
    when: (facet, _channel, context) => context?.requirement?.scale === 'discrete' && nearlyAllDifferent(facet),
    place: 'end',
    because: '"{column}" holds {cardinality} different values in {nonMissing} cells, so nearly every value is different — as a category it is a label or a note rather than a group, and it is offered at the end, after the columns a rule prefers, the columns no rule names and the columns a rule offers last',
  },
  {
    id: 'a-note-last',
    when: (facet) => facet.role === 'note',
    place: 'end',
    because: '"{column}" is a declared note — free text a chart does not read; it is offered at the end, after the columns a rule prefers, the columns no rule names and the columns a rule offers last',
  },
  {
    id: 'date-on-an-axis',
    channels: ['x', 'y'],
    when: (facet) => facet.type === 'date',
    place: 'first',
    because: '"{column}" is a date and {channel} is an ordered axis — time is the thing an axis reads best',
  },
  {
    id: 'a-prediction-on-x',
    channels: ['x'],
    when: (facet, _channel, context) => facet.origin === 'predicted' && pairsObservedWithPredicted(context),
    place: 'first',
    because: '"{column}" is declared {origin}, and a scatter puts what was predicted on x so what was measured is read against it on y — the observed-against-predicted plot',
  },
  {
    id: 'a-measurement-on-y',
    channels: ['y'],
    when: (facet, _channel, context) => facet.origin === 'measured' && pairsObservedWithPredicted(context),
    place: 'first',
    because: '"{column}" is declared {origin}, and a scatter puts what was measured on y, read against what was predicted on x — the observed-against-predicted plot',
  },
  {
    id: 'measure-on-a-magnitude',
    class: 'magnitude',
    when: (facet) => facet.role === 'measure',
    place: 'first',
    because: '"{column}" is a declared measure, and {channel} carries a magnitude',
  },
  {
    id: 'named-for-the-channel',
    when: (facet, channel) => CHANNEL_NAMES[channel]?.has(facet.field.toLowerCase()) ?? false,
    place: 'first',
    because: '"{column}" is named for the {channel} channel — somebody called it that, which is the most specific thing anybody has said about it',
  },
  {
    id: 'an-order-on-an-axis',
    channels: ['x', 'y'],
    // a declared dimension is a label written as a number (a cluster id, a tier): the person said it has no order to read
    when: (facet) => facet.scale === 'continuous' && facet.role !== 'dimension',
    place: 'first',
    because: '"{column}" is continuous — it carries an order of its own, and {channel} is an ordered axis; a category has no order to read along one',
  },
  {
    id: 'dimension-on-a-category',
    class: 'category',
    when: (facet) => facet.role === 'dimension',
    place: 'first',
    because: '"{column}" is a declared dimension, and {channel} carries a category',
  },
  {
    id: 'an-identifier-last',
    when: (facet) => facet.role === 'identifier',
    place: 'last',
    because: '"{column}" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared',
  },
]);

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
