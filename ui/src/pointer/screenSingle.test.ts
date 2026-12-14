// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { advance, mount, ring } from './screenGesture.test.helpers.js';

const single = { pointBeforeAnswer: true, pairedPoints: false };

it.each([false, true])('waits for a verified single ring before returning an answer with reduced motion %s', async reduced => {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  const { turn, pair, assistant, onShown, onEmit } = await mount({ ...single, glide: reduced });
  const { snapshot, mark } = pair;
  const deliver = vi.fn(() => ring());
  const result = turn.call('point_at_mark', { snapshot, mark }).then(deliver);
  await advance(699);
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(onShown.mock.calls[0]![0].label).toBe('A');
  expect(deliver).not.toHaveBeenCalled();
  expect(ring()).toBeTruthy();
  expect(assistant.cueShowing()).toBe(true);
  expect(await turn.call('point_at_mark', { snapshot, mark })).toMatchObject({ reason: 'busy' });
  await advance(1);
  expect(await result).toBeNull();
  expect(deliver).toHaveBeenCalledWith({ ok: true, display: 'shown', action: 'point_only', mark });
  expect(onEmit).not.toHaveBeenCalled();
});

it.each(['resize', 'abort', 'revoke', 'move', 'change', 'reset'])('refuses a lost single finding on %s', async event => {
  const { turn, pair, assistant, controller, scope, svg, data } = await mount(single);
  const result = turn.finding(pair.snapshot, { subject: 'leaders', chart: 'c1' });
  await advance(699);
  switch (event) {
    case 'resize': window.dispatchEvent(new Event('resize')); break;
    case 'abort': controller.abort(); break;
    case 'revoke': scope.value = null; break;
    case 'reset': assistant.reset(); break;
    case 'move': svg.getBoundingClientRect = () => ({ left: 12, top: 0, width: 400, height: 250 }) as DOMRect; break;
    case 'change': data[1]!.count++; break;
  }
  await advance(1);
  expect(await result).toEqual({ ok: false, reason: ['resize', 'abort'].includes(event) ? 'stopped' : 'refresh_context' });
  expect(ring()).toBeNull();
});

it('keeps the next turn’s cue intact when it supersedes a single point', async () => {
  const { assistant, turn, pair } = await mount(single);
  const first = turn.finding(pair.snapshot, { subject: 'leaders', chart: 'c1' });
  await advance(50);
  const next = await assistant.prepareWithMeasurements();
  const read = next.measurements;
  if (!read.ok) throw Error('Missing picture');
  const second = next.finding(read.snapshot, { subject: 'leaders', chart: 'c1' });
  await advance(50);
  expect(await first).toEqual({ ok: false, reason: 'refresh_context' });
  expect(ring()).toBeTruthy();
  await advance(650);
  expect(await second).toMatchObject({ ok: true, display: 'shown', facts: { values: [{ label: 'B' }] } });
});
