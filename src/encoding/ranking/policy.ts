import { type RankingRule, rowNameGroupsNothing, nearlyAllDifferent, pairsObservedWithPredicted, CHANNEL_NAMES } from './rules.js';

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
 * (`CHART_REQUIREMENTS.line.x`, `../requirements.ts`). Membership widened, so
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
 * (`../propose.ts` drops it by the same predicate), the way CompassQL does not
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
 * fit side of the same declaration lives in the validator (`../validate.ts` ·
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
    because: '"{column}" is declared {origin}, and the observed-against-predicted convention puts a prediction on x so a measurement can be read against it on y',
  },
  {
    id: 'a-measurement-on-y',
    channels: ['y'],
    when: (facet, _channel, context) => facet.origin === 'measured' && pairsObservedWithPredicted(context),
    place: 'first',
    because: '"{column}" is declared {origin}, and the observed-against-predicted convention puts a measurement on y so it can be read against a prediction on x',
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
