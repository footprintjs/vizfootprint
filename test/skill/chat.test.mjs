// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import { setup } from './mount.mjs';
import { connect } from '../../skills/vizfootprint/examples/chat.mjs';
import { scripted, show, start, change } from '../../skills/vizfootprint/examples/model.mjs';

afterEach(cleanup);

it('sends conversation, changed picture and paired tool results to the provider', async () => {
  const app = setup(), requests = [];
  const ask = connect(app, request => {
    requests.push(request);
    return scripted(request);
  }, () => 'viewer');
  const first = await ask(start);
  expect(first.answer).toContain('18 ms');
  app.click();
  const next = await ask(change);
  expect(next.answer).toBe('You chose Blue at 18 ms.');
  expect(next.packet.kind).toBe('delta');
  const third = await ask(show);
  expect(requests.at(-1).history.map(t => t.answer)).toEqual([first.answer, next.answer]);
  expect(third.results.map(t => t.name)).toEqual(['chart_context', 'point_at_mark']);
  expect(third.results[1].args.snapshot).toBe(third.results[0].result.snapshot);
  // Only a real rendered page can confirm pointing.
  expect(third.answer).toBe('I could not show that bar.');
  expect(requests.at(-1).system).toBe(requests[0].system);
  expect(requests.at(-1).tools).toEqual(requests[0].tools);
  app.dispose();
});

it('rejects unadvertised tools, duplicate request IDs and stale answers', async () => {
  const app = setup(), grant = () => 'viewer';
  const request = { id: 'one', name: 'chart_context', args: {} };
  await expect(connect(app, () => ({ ...request, name: 'write' }), grant)(start)).rejects.toThrow('Unexpected');
  await expect(connect(app, () => request, grant)(start)).rejects.toThrow('Unexpected');
  await expect(connect(app, () => { app.click(); return { answer: 'old' }; }, grant)(start)).rejects.toThrow('Refresh');
  app.dispose();
});

it('drops the old description chain after compaction and refuses a changed grant', async () => {
  const app = setup(), requests = [];
  let scope = 'original';
  const ask = connect(app, req => { requests.push(req); return { answer: 'ok' }; }, () => scope);
  for (let i = 0; i < 7; i++) await ask(String(i));
  expect(requests.at(-1).packet.kind).toBe('full');
  expect(requests.at(-1).history).toEqual([{ question: '5', answer: 'ok' }]);
  scope = 'other';
  await expect(ask('8')).rejects.toThrow('new conversation');
  expect(requests.length).toBe(7);
  app.dispose();
});

it('delivers both chains in one host call and compacts both together', async () => {
  const app = setup(), requests = [];
  const ask = connect(app, req => { requests.push(req); return { answer: 'ok' }; },
    () => 'viewer', { withMeasurements: true });
  await ask('first');
  app.click();
  await ask('now');
  const [original, follow] = requests;
  expect(original.measurements.kind).toBe('full');
  expect(follow.history[0].measurements).toEqual(original.measurements);
  expect(follow.packet.kind).toBe('delta');
  expect(follow.measurements).toMatchObject({ kind: 'delta', base: original.measurements.snapshot });
  for (let i = 0; i < 5; i++) await ask(String(i));
  expect(requests.at(-1).packet.kind).toBe('full');
  expect(requests.at(-1).measurements.kind).toBe('full');
  expect(requests.at(-1).history[0]).not.toHaveProperty('measurements');
  app.dispose();
});
