import assert from 'node:assert/strict';
import test from 'node:test';
import { model, runTurn } from '../agent.mjs';
import { verify } from '../evidence.mjs';

function ict(metric) {
  const values = metric === 'female' ? [1477, 1792, 2327, 2336, 3019] : [3215, 4184, 5154, 4905, 6124];
  return verify({
    state: { tab: 'graduates', field: 'ict', metric, selected: '2022', cursor: 2 },
    bars: values.map((measure, i) => ({ label: String(2020 + i), measure, selected: i === 2 })),
  });
}

// Script only the model transport. AgentFootprint executes the tool, creates
// the checkpoint and resumes the conversation on a changed chart.
function scripted(...replies) {
  const requests = [];
  const native = { async complete(request) {
    requests.push(request);
    assert.equal(request.model, model);
    assert.ok(replies.length, 'unexpected model call');
    const reply = replies.shift();
    return { usage: { input: 40, output: 12 }, ...(typeof reply === 'string'
      ? { content: reply, toolCalls: [], stopReason: 'end_turn' }
      : { content: 'draft only', toolCalls: [reply], stopReason: 'tool_use' }) };
  } };
  return { requests, ask: (question, context, prior) =>
    runTurn({ native, question, context, prior, signal: new AbortController().signal }) };
}
const point = (id, label) => ({ id, name: 'point_at_mark', args: { labels: [label] } });
// These agent-only cases start the follow-up with a confirmed browser landing.
const displayed = turn => ({ ...turn, view: { ...turn.view, indicatedBars: turn.targets } });
const payload = request => JSON.parse(request.messages.findLast(message => message.role === 'user').content);
const peak = 'Which year had the most ICT graduates?';
const answer = 'ICT had 6,124 graduates in 2024.';
const followUp = 'How many women graduated that year? Show me that bar.';
const corrected = 'In 2024, 3,019 women graduated in ICT.';

test('that year follows the indicated 2024 bar through a measure change, leaving 2022 selected', async () => {
  const { requests, ask } = scripted(point('initial', '2024'), answer, point('follow', '2024'), corrected);
  const first = await ask(peak, ict('total'));
  assert.equal(first.view.indicatedBars, undefined);
  const second = await ask(followUp, ict('female'), displayed(first));
  assert.equal(requests.length, 4);
  const [,, follow, finish] = requests;
  assert.deepEqual(follow.messages.slice(0, -1), [{ role: 'user', content: peak }, { role: 'assistant', content: answer }]);
  const { question, previousView, chart_context: chart } = payload(follow);
  assert.equal(question, followUp);
  assert.equal(previousView.focus, '2022');
  assert.deepEqual(previousView.indicatedBars, ['2024']);
  assert.equal(chart.selection, '2022');
  assert.deepEqual(chart.referencedBar, { bar: '2024', count: 3019 });
  assert.deepEqual(follow.tools.find(t => t.name === 'point_at_mark').inputSchema.properties.labels.items.enum, ['2024']);
  assert.equal(finish.messages.at(-2).content, '');
  assert.equal(finish.messages.at(-1).toolCallId, 'follow');
  assert.deepEqual(JSON.parse(finish.messages.at(-1).content).requested, ['2024']);
  assert.equal(second.text, corrected);
  assert.equal(second.count, 2);
  assert.deepEqual(second.calls, ['chart_context', 'point_at_mark']);
  assert.deepEqual(second.targets, ['2024']);
  assert.equal(second.view.focus, '2022');
});

test('an explicit question about the selection can still point to 2022', async () => {
  const { requests, ask } = scripted(point('initial', '2024'), answer, point('current', '2022'), '2,327 women in 2022.');
  const prior = await ask(peak, ict('total'));
  const next = await ask('Show me that year in the current selection.', ict('female'), displayed(prior));
  assert.equal(payload(requests[2]).chart_context.referencedBar, undefined);
  assert.deepEqual(next.targets, ['2022']);
});

for (const [reason, bad] of [
  ['the prior metric', 'In 2024, 6,124 women graduated in ICT.'],
  ['a larger count containing the right digits', '13,019 women graduated in 2024.'],
  ['a longer year containing the right digits', '3,019 women graduated in 20245.'],
  ['a fractional count', '3,019.5 women graduated in 2024.'],
]) {
  test('a follow-up retries and discards ' + reason, async () => {
    const { requests, ask } = scripted(point('initial', '2024'), answer, bad, point('fixed', '2024'), corrected);
    const prior = await ask(peak, ict('total'));
    const next = await ask(followUp, ict('female'), displayed(prior));
    assert.ok(payload(requests[3]).correction);
    assert.equal(next.text, corrected);
    assert.equal(next.count, 3);
    assert.deepEqual(next.targets, ['2024']);
    assert.ok(!next.checkpoint.history.some(m => m.content === bad));
  });
}

const percentQuestion = 'What percent more female graduates were there in 2024 than 2020?';
const more = '2024 has 104.40% more female graduates than 2020.';
const fewer = '2020 has 51.08% fewer female graduates than 2024.';
const wrong = '2024 has 51.08% more female graduates than 2020.';

test('the exact directional comparison is supported when requested', async () => {
  const { requests, ask } = scripted(more);
  const result = await ask(percentQuestion, ict('female'));
  const facts = payload(requests[0]).chart_context.percentFacts;
  assert.ok(facts.includes(more) && facts.includes(fewer) && !facts.includes(wrong));
  assert.equal(requests.length, 1);
  assert.equal(result.text, more);
});

test('a swapped denominator discards the entire draft and retries once with counts', async () => {
  const counts = 'There were 1,542 more female graduates in 2024 than in 2020.';
  const { requests, ask } = scripted(point('discard', '2020'), wrong, point('fixed', '2024'), counts);
  const result = await ask(percentQuestion, ict('female'));
  assert.equal(requests.length, 4);
  assert.equal(result.count, requests.length);
  assert.match(payload(requests[2]).correction, /counts only/i);
  assert.equal(requests[2].messages.length, 1);
  assert.equal(result.text, counts);
  assert.deepEqual(result.targets, ['2024']);
  assert.ok(!result.checkpoint.history.some(m => m.content === wrong));
});

test('a second ungrounded answer fails closed and a count question gets no percent facts', async () => {
  const { requests, ask } = scripted(more, wrong);
  await assert.rejects(ask('How many women graduated in 2024?', ict('female')), /Unconfirmed/);
  assert.equal(requests.length, 2);
  assert.deepEqual(payload(requests[0]).chart_context.percentFacts, []);
});
