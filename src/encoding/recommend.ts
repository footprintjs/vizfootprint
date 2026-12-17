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

export {
  CHANNEL_NAMES,
  SPARSE_SHARE,
  DISTINCT_SHARE,
  DISTINCT_AT_LEAST,
  nearlyAllDifferent,
  GROUPING_AXES,
  groupsRows,
  rowNameGroupsNothing,
} from './ranking/rules.js';
export type { RankingRule } from './ranking/rules.js';
export { DEFAULT_RANKING_REASON, RANKING_POLICY } from './ranking/policy.js';
export { READING_SENTENCES, placeIn, COVERAGE_SENTENCES, coverageOf, policyRecommender } from './ranking/placement.js';
export type { Placement, Coverage } from './ranking/placement.js';
