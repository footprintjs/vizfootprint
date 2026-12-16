/**
 * vizfootprint/encoding — the encoding plane: which column may sit on which
 * channel, as data one validator reads behind three doors (build, dispatch,
 * lint). See ./README.md.
 */
export {
  MAGNITUDE_CHANNELS,
  CATEGORY_CHANNELS,
  POSITIONAL_CHANNELS,
  CHANNEL_CLASSES,
  RULE_KINDS,
  RULE_SCOPES,
  COLUMN_ROLES,
  COLUMN_SCALES,
  COLUMN_MEANING_KEYS,
  COLUMN_BETTER,
  COLUMN_ORIGINS,
} from './types.js';
export type {
  ChannelClass,
  ChannelRequirement,
  ChannelRequirements,
  RuleScope,
  NeverOnRule,
  NeverTogetherRule,
  OnlyWithRule,
  BusinessRule,
  EncodingPolicy,
  EncodingRules,
  EncodingProblem,
  Coercer,
  Explainer,
  Fit,
  Recommender,
  RankContext,
  EncodingPorts,
  EncodingSurface,
  Bindings,
  ColumnDecl,
} from './types.js';
export { DEFAULT_CHANNEL_REQUIREMENTS, CHART_REQUIREMENTS, KINDS_NOT_PROPOSED, requirementFor, chartKindsOf, channelsOf } from './requirements.js';
export { SENTENCES, fill, listOf } from './sentences.js';
// the reading rule (matrix or node-link) — the rules themselves ship beside the
// function that reads them, so a consumer can show a person the whole set
export { GRAPH_READING_RULES, DEFAULT_GRAPH_READING, CHART_KIND_FOR_READING, DENSE_AT, BIG_AT, densityOf, graphReadingFor } from './graphReading.js';
export type { GraphFact, GraphQuestion, GraphReading, GraphReadingKind, GraphReadingRule } from './graphReading.js';
export { resolveFacets, resolveFacet, scaleOfType, landedMeaning } from './facets.js';
export type { FacetSource } from './facets.js';
export { BUILTIN_RULES, validateBindings, requirementFailure, refuses, ruleId } from './validate.js';
export type { ValidateInput } from './validate.js';
export { landedColumnProblems, validateColumnDecls, validateEncodingRulesShape } from './shape.js';
export { fitsFor, acceptsOf } from './fits.js';
export type { FitsInput } from './fits.js';
// The same answer one step earlier — before a dashboard exists to ask.
export { whatFits, WHAT_FITS_VIEW_ID } from './whatFits.js';
export type { FitColumn, WhatFitsInput } from './whatFits.js';
// The default recommender: preferences as DATA, ordering what `whatFits` admitted.
export { columnTitle, titleIsDeclared } from './columnTitle.js';
export type { TitledColumn } from './columnTitle.js';
// a number and its unit as a person reads them: the charts, the Studio and a page's own words ask this one owner
export { amountText, numberText, unitSign, withUnit } from './amount.js';
export { RANKING_POLICY, CHANNEL_NAMES, DEFAULT_RANKING_REASON, COVERAGE_SENTENCES, READING_SENTENCES, SPARSE_SHARE, DISTINCT_SHARE, DISTINCT_AT_LEAST, coverageOf, placeIn, policyRecommender } from './recommend.js';
export type { RankingRule, Placement, Coverage } from './recommend.js';
// Whole charts, proposed — `whatFits` and the recommender, composed.
export { proposeCharts, proposableKinds, OFFER_SENTENCES, PROPOSAL_LIMIT, PROPOSAL_CANDIDATES, PROPOSAL_BINDINGS } from './propose.js';
export type { ChartProposal, ChartProposals, ProposalKind, ProposeChartsInput } from './propose.js';
export { lintEncodings, pageBindings, formatProblem } from './lint.js';
export type { LintInput } from './lint.js';
export { describeRules, describeRule } from './describe.js';
export type { RuleLine } from './describe.js';
export { discreteCoercer, BUILTIN_COERCERS } from './coercers.js';
// THE FRAME: the one place a declared `ChannelResolution` becomes an actual domain
// (layers on one frame — the def declares, this folds; see ./frame.ts).
export { frameDomains, frameLint, frameScaleOf, resolutionFor, zeroAnchorsChannel, zeroPolicyFor, mayTakeFirstScale, firstScaleTakenRefusal, FRAME_LAYER_LINT, ZERO_ANCHORED_KINDS } from './frame.js';
// law 12 — zero is a place on the axis: which marks draw a guide there, the words for one that does not,
// the logarithm's own vocabulary for a key that asked for a zero it has none of, and the closed-interval test
export { drawsZeroGuide, zeroGuideKindRefusal, logOnExtentRefusal, noZeroOnALogAxis, zeroOnAxis } from './frame.js';
export { scaleKindOf, needsANumberRefusal } from './frame.js';
export { COUNT_MARKS, boundsFitACount, countBoundsRefusal, histogramCountLogRefusal, countOffAxisRefusal } from './frame.js';
// a band is a range too (law 13): the ONE predicate both twins ask about a declared interval gesture, and the ONE sentence they both say
export { drawsIntervalBrush, intervalGestureRefusal } from './frame.js';
// …and law 13 one layer in, at the VALUE: whether a clause a gesture actually delivered can address the
// axis it names, and the words for one that cannot (the conformance kit's own fence — a def declares
// no values, so the door above cannot ask this)
export { intervalAddresses, unaddressableIntervalRefusal } from './frame.js';
// …and the same law for the kinds that carry VALUES rather than bounds — a point and a match. One
// fan-out over the three single-column kinds (`unaddressableClause`) with the evidence riding back, one
// sentence for all three (`unaddressableValueRefusal`, the interval arm verbatim), and the per-value
// predicate under both (`valueAddresses`). Asked by the SESSION's probe door and by the conformance
// kit, so a clause that can keep no row is refused by name instead of landing a commit that kept nothing
export { valueAddresses, unaddressableClause, unaddressableValueRefusal } from './frame.js';
// what a group value is, and a frame's list of them — the fold and the grouped charts read one owner
export { GROUP_CHANNEL, groupList, groupValueOf } from './groupValues.js';
export type { GroupValue } from './groupValues.js';
export type { AddressedClauseKind, ChannelValues, EffectiveResolution, FrameLayer, FrameNote, ResolvedChannel, ResolvedDomain, UnfoldedDomain } from './frame.js';
