// Routing tests exercise the real consumer through this private package.
// Keeping imports here lets Node and TypeScript resolve the same demo lock.
export { Agent, defineTool } from 'agentfootprint';
export { mock } from 'agentfootprint/providers';
export {
  DEFAULT_ROUTING_POLICY,
  decideTier2,
  keywordScorer,
  validateIntentScores,
  type IntentCandidate,
  type IntentScorer,
  type RoutingPolicy,
} from 'agentfootprint/skill-graph';
