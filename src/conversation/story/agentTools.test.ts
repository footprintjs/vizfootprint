import { afterEach, expect, it } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { answerOf, clientOf } from '../../agent/agentTools/overMcp.fixture.js';
import type { ToolCall } from '../../agent/agentTools/types.js';
import { createStoryTool, storyAgentTools, type StoryInput } from '../index.js';

const HOURS: StoryInput = {
  ref: 'team/012', scope: 'Example', from: 2021, to: 2021, order: 'highest', mode: 'totals',
  series: [{ id: 'hours', title: 'Hours', unit: 'hours', source: { title: 'Hours', url: 'https://example.org' },
    rows: [{ year: 2021, value: 20, ids: ['event/1'] }] }],
};
const read = (ref: string) => (ref === HOURS.ref ? HOURS : undefined);
const TELL = { name: 'create_story', input: { ref: HOURS.ref } };

const clients: Client[] = [];
afterEach(() => Promise.all(clients.splice(0).map((client) => client.close())));

it('a real server lists the one tool and answers as the tool itself does', async () => {
  const client = await clientOf(storyAgentTools(read));
  clients.push(client);
  const { execute, ...spec } = createStoryTool(read);
  expect((await client.listTools()).tools).toEqual([{ ...spec, annotations: { readOnlyHint: true } }]);
  expect(client.getInstructions()).toContain('Never fill in a number from memory.');
  const story = await client.callTool({ name: spec.name, arguments: TELL.input });
  expect(answerOf(story)).toEqual(JSON.parse(JSON.stringify(await execute(TELL.input))));
  const none = await client.callTool({ name: spec.name, arguments: { ref: 'other' } });
  expect(answerOf(none)).toEqual({ status: 'unknown' });
  expect([story.isError, none.isError]).toEqual([undefined, true]);
});

it.each<[string, unknown]>([
  ['another tool', { name: 'wrong', input: TELL.input }],
  ['a result that this person may not see', { name: 'create_story', input: { ref: 'other' } }],
  ['rows that the caller made up', { name: 'create_story', input: { ref: HOURS.ref, rows: [] } }],
  ['no input', { name: 'create_story' }],
  ['no call at all', null],
  ['a call that breaks when it is read', { name: 'create_story', get input() { throw new Error('its own trouble'); } }],
])('%s: no story, and one after it comes all the same', async (_what, call) => {
  const tools = storyAgentTools(read);
  const [none, story] = await tools.turn([call as ToolCall, TELL]);
  expect(none).toStrictEqual({ status: 'unknown' });
  expect(story).toMatchObject({ status: 'ready', story: { ref: HOURS.ref } });
  expect([none, story].map(tools.isError)).toStrictEqual([true, false]);
});

it('answers a question where the app takes one, and nothing when nobody waits any more', async () => {
  const asked: string[] = [];
  const tools = storyAgentTools(read, (question) => { asked.push(question); return HOURS; });
  const call = { name: 'create_story', input: { question: 'Who worked most?' } };
  expect(await tools.turn([call])).toMatchObject([{ status: 'ready' }]);
  expect(await tools.turn([call], AbortSignal.abort())).toStrictEqual([{ status: 'unknown' }]);
  expect(asked).toStrictEqual(['Who worked most?']);
});
