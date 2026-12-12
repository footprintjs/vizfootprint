// Node 22+. Offline model, real session and real AgentFootprint tool execution.
// Tested with AgentFootprint 20.23.0. No browser or model credentials required.
import assert from 'node:assert/strict';
import { Agent, defineTool } from 'agentfootprint';
import { mock } from 'agentfootprint/providers';
import { buildDashboard, vizAsTools } from 'vizfootprint';

const session = await buildDashboard({
  data: { sales: { rows: [{ units: 1 }, { units: 3 }] } }, defaultTable: 'sales',
  actors: { sizes: { actor: 'user', label: 'Order sizes' } },
}).createSession();
const port = vizAsTools(session, { as: 'agent' });
const read = port.tools().find(t => t.name === 'viz.whats_here');
assert.ok(read);
const results = [];
const toolName = 'inspect_dashboard';
const tool = defineTool({
  name: toolName, description: 'Read the current authorized dashboard views.', inputSchema: read.inputSchema,
  async execute(args) {
    // This in-process sample owns one session. A service rechecks the caller here.
    const result = await port.call(read.name, args);
    results.push(result);
    return result;
  },
});

const ask = 'Which views are available?';
const answer = 'I found the sizes view. I can check it again after you change the dashboard.';
const follow = 'Then do that.';
const inspect = id => ({ toolCalls: [{ id, name: toolName, args: {} }] });
const replies = [inspect('first'), { content: answer }, inspect('again'), { content: 'I checked the current view again.' }];
const provider = mock({ chunkDelayMs: 0, thinkingMs: 0, respond(request) {
  if (replies.length === 2) {
    const dialogue = request.messages.map(m => m.content);
    assert.ok(dialogue.includes(ask) && dialogue.includes(answer) && dialogue.includes(follow));
  }
  return replies.shift();
} });
// example:start continue
const create = () => Agent.create({ provider, model: 'mock' }).tool(tool).build();
const first = create();
await first.run({ message: ask });
await create().run({ message: follow, continueFrom: await first.checkpoint() });
// example:end continue
assert.equal(results.length, 2);
for (const result of results) assert.match(JSON.stringify(result), /sizes/);
console.log('PASS — previous dialogue retained, two independent reads');
