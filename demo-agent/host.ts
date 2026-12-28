// Tests outside this folder reach the real agent library through this file.
// Keeping the imports here lets Node and TypeScript resolve the demo's own lock.
export { Agent, defineTool } from 'agentfootprint';
export { mock } from 'agentfootprint/providers';
