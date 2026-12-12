import assert from 'node:assert/strict';
import { request } from 'node:http';
import test from 'node:test';
import { initial } from '../../measurements.mjs';
import { chatHost } from '../host.mjs';
import { serve } from '../server.mjs';

const input = {
  question: 'Which sector has more students?', previous: null, state: initial('schools'),
  bars: [{ label: 'Public', measure: 287725, selected: false }, { label: 'Private', measure: 793295, selected: false }],
};
const signal = new AbortController().signal;
const result = ({ question, context }) => ({
  text: question, targets: [], calls: ['chart_context'], count: 1,
  checkpoint: { question }, view: { selection: context.selection },
});

test('invalid requests, foreign continuations and stale bars never reach the runner', async () => {
  let calls = 0;
  const reply = chatHost(null, { run: turn => { calls++; return result(turn); } });
  for (const patch of [{ question: '  ' }, { question: 42 }, { question: 'x'.repeat(601) }, { previous: {} }]) {
    assert.deepEqual(await reply({ ...input, ...patch }, signal), [400]);
  }
  assert.deepEqual(await reply({ ...input, previous: 'foreign' }, signal), [409]);
  assert.deepEqual(await reply({ ...input, state: { ...input.state, metric: 'teachers' } }, signal), [422]);
  assert.equal(calls, 0);
  assert.equal((await reply({ ...input, question: 'x'.repeat(600) }, signal))[0], 200);
  assert.equal(calls, 1);
});

test('an older response finishing last cannot replace the displayed turn’s continuation', async () => {
  const pending = Promise.withResolvers();
  const received = [];
  const reply = chatHost(null, { run: async turn => {
    received.push(turn);
    if (turn.question === 'old') await pending.promise;
    return result(turn);
  } });
  const [, first] = await reply(input, signal);
  const branch = { ...input, previous: first.next };
  const delayed = reply({ ...branch, question: 'old' }, signal);
  const [, shown] = await reply({ ...branch, question: 'shown', state: { ...input.state, selected: 'Public' },
    bars: [{ ...input.bars[0], selected: true }, input.bars[1]] }, signal);
  pending.resolve();
  const [, late] = await delayed;
  assert.notEqual(late.next, shown.next);
  assert.deepEqual(Object.keys(shown).sort(), ['calls', 'modelCalls', 'next', 'targets', 'text']);
  await reply({ ...input, previous: shown.next, question: 'follow-up' }, signal);
  assert.equal(received[1].prior.checkpoint.question, input.question);
  assert.equal(received[2].prior.checkpoint.question, input.question);
  assert.equal(received[3].prior.checkpoint.question, 'shown');
  assert.equal(received[3].prior.view.selection, 'Public');
  assert.equal(received[3].context.selection, null);
  await reply(input, signal);
  assert.equal(received[4].prior, undefined);
});

test('continuations expire independently and the oldest is evicted at capacity', async () => {
  let time = 0;
  const reply = chatHost(null, { now: () => time, run: result });
  const [, first] = await reply(input, signal);
  time = 30 * 60_000 - 1;
  const [, current] = await reply({ ...input, previous: first.next }, signal);
  time += 2;
  assert.deepEqual(await reply({ ...input, previous: first.next }, signal), [409]);
  for (let i = 0; i < 31; i++) {
    time += 10_000;
    assert.equal((await reply(input, signal))[0], 200);
  }
  assert.equal((await reply({ ...input, previous: current.next }, signal))[0], 200);
  assert.deepEqual(await reply({ ...input, previous: current.next }, signal), [409]);
});

test('the two in-flight slots are released on cancellation and the minute budget resets', async () => {
  const gate = Promise.withResolvers();
  const controller = new AbortController();
  let calls = 0, time = 0;
  const reply = chatHost(null, { now: () => time, run: async turn => {
    calls++;
    await gate.promise;
    return result(turn);
  } });
  const first = reply(input, controller.signal);
  const second = reply(input, signal);
  assert.deepEqual(await reply(input, signal), [429]);
  assert.equal(calls, 2);
  controller.abort();
  gate.resolve();
  await assert.rejects(first, { name: 'AbortError' });
  assert.equal((await second)[0], 200);
  const both = await Promise.all([reply(input, signal), reply(input, signal)]);
  assert.deepEqual(both.map(([status]) => status), [200, 200]);
  for (let i = 0; i < 10; i++) assert.equal((await reply(input, signal))[0], 200);
  assert.deepEqual(await reply(input, signal), [429]);
  assert.equal(calls, 14);
  time = 60_000;
  assert.equal((await reply(input, signal))[0], 200);
});

test('only a same-origin loopback JSON POST reaches chat, with a bounded body and no caching', async t => {
  const calls = [];
  const server = await serve({ port: 0, page: '<p>Board</p>', chat: async (input, signal) => {
    calls.push({ input, signal });
    return [200, { text: 'ok' }];
  } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  const host = address + ':' + port;
  const headers = { host, origin: 'http://' + host, 'content-type': 'application/json; charset=utf-8' };
  function send({ method = 'POST', path = '/education/chat', fields = {}, body = '{}' } = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ host: address, port, method, path, headers: { ...headers, ...fields }, agent: false }, res => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.end(body);
    });
  }
  for (const fields of [{ host: 'localhost:' + port }, { origin: '' }, { origin: 'https://elsewhere.invalid' },
    { 'content-type': 'text/plain' }]) {
    assert.equal((await send({ fields })).status, 403);
  }
  assert.equal((await send({ method: 'GET', body: '' })).status, 404);
  assert.equal((await send({ path: '/chat' })).status, 404);
  assert.equal((await send({ body: '{' })).status, 400);
  const body = JSON.stringify('é'.repeat(4095));
  assert.equal(Buffer.byteLength(body), 8192);
  assert.equal((await send({ body: body + ' ' })).status, 400);
  assert.equal(calls.length, 0);
  const response = await send({ body });
  assert.equal(response.status, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.deepEqual(JSON.parse(response.data), { text: 'ok' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input, JSON.parse(body));
  assert.ok(calls[0].signal instanceof AbortSignal);
});
