// Implementation and design notes in ranking/README.md.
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
