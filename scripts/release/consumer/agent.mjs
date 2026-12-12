import assert from 'node:assert/strict';
import { Agent, defineTool } from 'agentfootprint';
import { mock } from 'agentfootprint/providers';
import { buildDashboard, vizAsTools } from 'vizfootprint';

const dashboard = buildDashboard({
  data: { sales: { rows: [{ units: 1 }, { units: 3 }] } }, defaultTable: 'sales',
  actors: { sizes: { actor: 'user', label: 'Order sizes' } },
});
const port = vizAsTools(await dashboard.createSession(), { as: 'agent', notes: true });
assert.equal(port.tools().length, 10);
const provider = mock({ replies: [
  { toolCalls: [{ id: 'look1', name: 'inspect', args: {} }] },
  { content: 'I checked the dashboard.' },
] });
const observed = [];
const agent = Agent.create({ provider, model: 'mock' }).tool(defineTool({
  name: 'inspect', description: 'Read current visible charts', inputSchema: { type: 'object', properties: {} },
  async execute() {
    const seen = await port.call('viz.whats_here');
    observed.push(seen);
    return seen;
  },
})).build();
const answer = await agent.run({ message: 'What charts can you read?' });
assert.match(answer, /I checked the dashboard/);
assert.equal(observed.length, 1);
assert.match(JSON.stringify(observed[0]), /sizes/);
