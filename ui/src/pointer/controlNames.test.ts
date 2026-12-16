/**
 * A CONTROL IS NAMED FOR A PERSON. The pointer's sentences go beside the arrow, to a live region and to the agent
 * that asked, so a control the library draws is called by what a person sees, never by the hook the page finds it by.
 */
import { describe, expect, it } from 'vitest';
import type { DispatchAction } from 'vizfootprint/session';
import { locatePort } from '../contract/locate.js';
import { placementOf, type RecordedAct, type ViewOnScreen } from './index.js';
import { said } from './words.js';

const view: ViewOnScreen = {
  element: '#flown', shows: { x: 'airport' }, locate: locatePort(), bands: ['x'], fieldControls: ['x'], sortableHeaders: ['date'],
  zooms: { x: { kind: 'numbers' } }, window: { x: [1, 2] },
};
const act = (body: Record<string, unknown>): RecordedAct => ({ viewId: 'flown', ...body }) as unknown as DispatchAction;

const ACTS: readonly (readonly [string, RecordedAct])[] = [
  ['step back', { step: 'back' }],
  ['step forward', { step: 'forward' }],
  ['move to a step', { seek: 's3' }],
  ['bookmark', act({ verb: 'bookmark', label: 'here' })],
  ['clear one selection', act({ verb: 'select', field: 'airport', value: null })],
  ['clear every selection', act({ verb: 'select', clear: 'all' })],
  ['reset a window', act({ verb: 'navigate', window: { x: null } })],
  ['choose a layout', act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus' })],
  ['focus a view', act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'focus', value: 'flown' })],
  ['change a column', act({ verb: 'reencode', channel: 'x', field: 'airline' })],
  ['sort a column', act({ verb: 'navigate', sort: [{ field: 'date', dir: 'asc' }] })],
];

describe('every control the library draws', () => {
  it.each(ACTS)('%s: no sentence shows a selector', (_, recorded) => {
    const answer = placementOf(recorded, () => view);
    if (!answer.placed || answer.placement.target.on !== 'element') throw new Error('expected a control');
    const { target } = answer.placement;
    for (const sentence of [said.asking(target), said.pressed(target), said.noElement(target), said.waiting(target)]) {
      expect(sentence).not.toMatch(/\[|data-|the control/);
    }
  });

  it('reads as a sentence', () => {
    const target = { on: 'element', selector: '[data-vzf="bookmark-open"]', name: 'the bookmark button' } as const;
    expect(said.asking(target)).toBe('Waiting for a yes or a no before the act on the bookmark button.');
    expect(said.noElement(target)).toBe('the bookmark button has no place on screen: it is not on the page.');
  });
});
