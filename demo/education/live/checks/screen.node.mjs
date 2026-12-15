import assert from 'node:assert/strict';
import test from 'node:test';
import { initial, screenVersion } from '../../measurements.mjs';
import { askTurn } from '../../conversation.mjs';
import { chatHost } from '../host.mjs';
import { withHistory, receiveScreen, promptScreen } from '../screen.mjs';

const signal = new AbortController().signal;
const state = initial('schools');
const bars = [{ label: 'Public', measure: 287725, selected: false }, { label: 'Private', measure: 793295, selected: false }];
const chart = { viewId: 'comparison', kind: 'bar', title: 'Students by sector · All UAE schools',
  marks: 2, omitted: 0, outline: { values: [], exclude: false } };
const full = { kind: 'full', cursor: 0, dataVersion: screenVersion(state), revision: 1, charts: [chart], omittedCharts: 0 };
const delta = { kind: 'delta', base: 1, revision: 1, cursor: 0, changed: [] };
const first = { state, bars, question: 'Which has more students?', previous: null, dashboard: full };
const response = { content: 'Private has 793,295 students.', toolCalls: [], stopReason: 'end_turn',
  usage: { input: 12, output: 6 } };

test('server binds the base to the viewer and dataset, rejects stale evidence and strips client extras', async () => {
  let grant = 'one';
  const log = [];
  const reply = chatHost({ async complete(request) { log.push(request); return response; } }, { grant: () => grant });
  const [, posted] = await reply({ ...first, dashboard: { ...full, charts: [{ ...chart, note: 'untrusted' }] } }, signal);
  assert.equal(posted.retained, 1);
  assert.doesNotMatch(JSON.stringify(log), /untrusted/);
  const next = { ...first, previous: posted.next, dashboard: delta };
  for (const dashboard of [
    undefined, { ...delta, base: 0 }, { ...delta, cursor: 7 }, { ...full, dataVersion: 'other' },
    { ...full, omittedCharts: 1 }, { ...full, charts: [] }, { ...full, charts: [chart, chart] },
    ...[{ viewId: 'extra' }, { kind: 'map' }, { title: 'other' }, { omitted: 1 }, { marks: 1 },
      { outline: { values: ['Public'], exclude: false } }].map(change => ({ ...full, charts: [{ ...chart, ...change }] })),
  ]) assert.deepEqual(await reply({ ...next, dashboard }, signal), [422]);
  assert.deepEqual(await reply({ ...next, bars: [{ ...bars[0], measure: 1 }, bars[1]] }, signal), [422]);
  assert.deepEqual(await reply({ ...next, state: { ...state, extra: 'students-per-teacher' } }, signal), [422]);
  assert.deepEqual(await reply({ ...next, previous: 'unknown' }, signal), [409]);
  grant = 'two';
  assert.deepEqual(await reply(next, signal), [409]);
  assert.deepEqual(await reply({ ...next, dashboard: full }, signal), [409]);
  grant = null;
  assert.deepEqual(await reply(first, signal), [409]);
  assert.equal(log.length, 1);
});

test('retiring the grant during a model call prevents tool execution, another send and acknowledgement', async () => {
  let grant = 'one', calls = 0;
  const reply = chatHost({ async complete() {
    calls++;
    grant = null;
    return { ...response, content: '', stopReason: 'tool_use',
      toolCalls: [{ id: '1', name: 'point_at_mark', args: { labels: ['Private'] } }] };
  } }, { grant: () => grant });
  assert.deepEqual(await reply(first, signal), [409]);
  assert.equal(calls, 1);
});

test('compacted model history receives a complete current picture, without attaching a base to unrelated text', () => {
  const chain = [{ question: 'previous', packet: full }, { question: 'now?', packet: delta }];
  for (const history of [[], [{ role: 'user', content: 'unrelated' }]]) {
    const original = structuredClone(history);
    assert.deepEqual(withHistory(history, { snapshot: full, chain }), full);
    assert.deepEqual(history, original);
  }
});

test('an expected chart missing from the current layout stops before reading marks or sending a request', async () => {
  const port = { call() { assert.fail('unexpected mark read'); } };
  const dashboard = { forTurn: () => ({ ...full, omittedCharts: 1 }) };
  await assert.rejects(askTurn({ dashboard, port, live: true, state, signal }), /unavailable/);
});

test('description loss retries one full read before dispatch, keeping delivered dialogue', async t => {
  const log = [];
  const host = chatHost({ async complete(request) { log.push(request); return response; } });
  let previous = null;
  for (let index = 0; index < 4; index++) {
    const [status, answer] = await host({ ...first, previous, question: 'Question ' + index, dashboard: index ? delta : full }, signal);
    assert.equal(status, 200);
    assert.equal(answer.retained, index < 3 ? 1 : undefined);
    previous = answer.next;
  }
  const statuses = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const [status, json] = await host(JSON.parse(init.body), signal);
    statuses.push(status);
    return Response.json(json ?? {}, { status });
  });
  let reads = 0;
  const port = { call() {
    reads++;
    return { ok: true, charts: [{ chart: 'schools' }], marks: bars.map(b => ({ ...b, chart: 'schools' })) };
  } };
  const options = { dashboard: { forTurn: retained => retained ? delta : full }, retained: full, valid: () => true,
    port, state, question: 'Still true?', last: { next: previous }, live: true, signal };
  const answer = await askTurn(options);
  assert.deepEqual(statuses, [428, 200]);
  assert.equal(reads, 2);
  assert.equal(answer.packet.kind, 'full');
  assert.equal(answer.retained, 1);
  assert.equal(log.length, 5);
  assert.equal(JSON.parse(log.at(-1).messages.at(-1).content).dashboard.kind, 'full');
  assert.ok(log.at(-1).messages.some(m => m.content === 'Question 3'));
  await assert.rejects(askTurn({ ...options, valid: () => false }), /422/);
  assert.equal(statuses.length, 2);
});

test('measurement reuse requires the exact question chain and freshly verified equal rows', () => {
  const context = { title: chart.title, bars: bars.map(b => ({ bar: b.label, count: b.measure })),
    selection: null, descending: [{ count: 793295, labels: ['Private'] }, { count: 287725, labels: ['Public'] }] };
  const previous = receiveScreen(first, undefined, context);
  const next = { ...first, dashboard: delta, question: 'and now?' };
  const same = receiveScreen(next, { screen: previous }, context);
  const transcript = () => [{ role: 'user', content: first.question }, { role: 'assistant', content: 'Private.' }];
  const history = transcript();
  const result = promptScreen(history, same, context);
  assert.equal(result.chart_context.barsFromRevision, 1);
  assert.deepEqual(JSON.parse(history[0].content).measurements.rows, [['Public', 287725], ['Private', 793295]]);
  assert.equal(result.chart_context.bars, undefined);
  for (const missing of [[], [{ role: 'user', content: 'different turn' }]]) {
    const packet = promptScreen(missing, same, context);
    assert.equal(packet.dashboard.kind, 'full');
    assert.deepEqual(packet.chart_context, context);
  }
  const changed = structuredClone(context);
  changed.bars[0].count = changed.descending[1].count = 42;
  const changedScreen = receiveScreen(next, { screen: previous }, changed);
  for (const screen of [same, changedScreen]) {
    const h = transcript();
    const packet = promptScreen(h, screen, changed);
    assert.equal(packet.chart_context.bars[0].count, 42);
    assert.equal(packet.chart_context.barsFromRevision, undefined);
    assert.doesNotMatch(JSON.stringify(h), /287725/);
  }
  const restored = receiveScreen(next, { screen: changedScreen }, context);
  assert.equal(promptScreen([...transcript(), { role: 'user', content: next.question }], restored, context).chart_context, context);
});
