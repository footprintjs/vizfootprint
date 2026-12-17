/**
 * PROPOSE A WHOLE CHART — the smart layer's one door, and it composes rather
 * than decides.
 *
 * `whatFits` answers one channel at a time: *may this column sit here, and if
 * not, why not*. A person at an authoring wizard has a harder question than
 * that, and it is the one nothing in this library answered: **given this table,
 * what chart should I make?** Answering it by hand means picking a kind,
 * guessing which column each channel wants, and finding out one refusal at a
 * time — which is a person doing the plane's own work, in their head, with less
 * evidence than the plane has.
 *
 * So: for every chart kind the requirement tables know, enumerate the bindings
 * that fit every channel of the kind, order them with the recommender, and hand
 * back the best few — each carrying, per channel, the sentence saying what the
 * channel takes and the sentence saying why that column was offered first.
 *
 * ## It adds no rule of its own
 *
 * Every binding in every proposal is one `whatFits` accepts, and a binding
 * `whatFits` refuses can never appear — `propose.test.ts` pins both directions.
 * That is not a nicety, it is the same law the three doors keep: one rule for
 * fit. This file does two things the plane does not: it ENUMERATES (which is
 * arithmetic, not law) and it ORDERS (which is the `Recommender` port, and the
 * default policy is `./recommend.ts`, data a host can read and replace).
 *
 * Four enumeration choices are stated here because they are not the plane's:
 *
 *   - **one column never sits on two channels of one chart.** The plane would
 *     allow it — nothing about `x = cases, y = cases` breaks a requirement —
 *     and it is still not a chart anybody meant to be offered.
 *   - **a chart kind that binds nothing is not proposed.** `table` names no
 *     channel, so there is nothing to bind, nothing to rank and nothing to give
 *     a reason for. It is offered by whoever draws the picker, not here.
 *   - **a column with no value in any row is never proposed** (`nonMissing:
 *     0`): every chart of it is empty. And **a column declared a `note`** —
 *     free text a person wrote beside the data — is never proposed either.
 *     Both hold under ANY recommender, because they are this file's and not
 *     the ranking's, and each such column is named in
 *     {@link ChartProposals.notEnumerated} with the reason. A column whose
 *     count nobody gave is not assumed empty: it is proposed.
 *   - **a row name never groups**: text whose values are nearly all different
 *     is never proposed on a channel that groups rows by value — a hue, a
 *     shape, a panel, a category (the studio's `bar` binds one), a bar's
 *     group, a box plot's x. The answer is the ranking's own
 *     (`./recommend.ts` · `rowNameGroupsNothing`, the predicate its
 *     `a-row-name-groups-nothing` rule names the column with), so the offer
 *     and the sentence cannot disagree. On an axis that places marks (a bar's
 *     x beside its y) it is still proposed, last: one bar per named row is a
 *     labelled list a reader can compare. Each such column and channel is
 *     named in `notEnumerated`.
 *   - **a picture that shows nothing is not proposed**: a binding whose every
 *     column holds one value in two cells or more (the host's `cardinality`
 *     and `nonMissing`, read as `one-value-last` reads them). Each such
 *     binding is named in `notEnumerated` with the reason. A one-value column
 *     beside one that varies is still offered (after the others).
 *
 * ## The caps, and saying when they bit
 *
 * Enumeration is a product, so it needs a ceiling, and a ceiling nobody is told
 * about is a silent omission. Both are constants below, and every one that bit
 * comes back as a sentence in {@link ChartProposals.notEnumerated} naming what
 * was left out. The per-CHANNEL ceiling bites on any ordinary table — five
 * columns fitting one channel is nothing unusual — and the per-KIND one cannot
 * bite on a built-in kind at all, because four candidates on at most three
 * channels is sixty-four. Both numbers are where a reader can check them.
 */

export { PROPOSAL_LIMIT, PROPOSAL_CANDIDATES, PROPOSAL_BINDINGS, OFFER_SENTENCES } from './proposal/contract.js';
export type { ProposalKind, ChartProposal, ChartProposals, ProposeChartsInput } from './proposal/contract.js';
export { proposeCharts, proposableKinds } from './proposal/charts.js';
