// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { screenFindingHandoff } from '../screen/index.js';
import { advance, mount } from './screenGesture.test.helpers.js';

it.each([false, true])('follows the page’s confirmed finding with a peer %s', async paired => {
  const { turn, pair, onShown, onEmit } = await mount({ pointBeforeAnswer: true });
  const pending = turn.finding(pair.snapshot, { subject: 'mark', mark: pair.mark, ...(paired && { peerLabel: 'B' }) });
  await advance(1500);
  const receipt = await pending;
  expect(turn.current()).toBe(true);
  expect(onShown).toHaveBeenCalledTimes(paired ? 2 : 1);
  expect(onEmit).not.toHaveBeenCalled();
  expect(screenFindingHandoff(JSON.parse(JSON.stringify(receipt)))).toContain('pointer');
});

it('withholds guidance if the second point was cancelled', async () => {
  const { turn, pair, controller } = await mount();
  const pending = turn.finding(pair.snapshot, { subject: 'mark', mark: pair.mark, peerLabel: 'B' });
  await advance(150);
  controller.abort();
  await advance(800);
  const receipt = await pending;
  expect(receipt).toMatchObject({ ok: false, points: [{ display: 'shown' }, { display: 'not_attempted' }] });
  expect(screenFindingHandoff(receipt)).toBeUndefined();
});

it('skips text, clarification, stale turns and plain point calls', async () => {
  const { turn, pair, scope } = await mount();
  for (const subject of ['text_only', 'clarify']) {
    expect(screenFindingHandoff(await turn.finding(pair.snapshot, { subject }))).toBeUndefined();
  }
  const args = { subject: 'leaders', chart: 'c1' };
  expect(screenFindingHandoff(await turn.finding(pair.snapshot, args, { textOnly: true }))).toBeUndefined();
  const point = await turn.call('point_at_mark', { snapshot: pair.snapshot, mark: pair.mark });
  expect(point).toMatchObject({ ok: true, display: 'shown' });
  expect(screenFindingHandoff(point)).toBeUndefined();
  scope.value = null;
  expect(screenFindingHandoff(await turn.finding(pair.snapshot, args))).toBeUndefined();
});
