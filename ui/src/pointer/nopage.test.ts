// @vitest-environment node
/**
 * WHERE THERE IS NO PAGE (a server render): making a pointer never throws, its
 * stage is made at first use and draws nothing, and every placement has no
 * place, in a plain sentence.
 */
import { describe, expect, it } from 'vitest';
import { createPointer, whereOnPage, type Placement } from './index.js';

const placement: Placement = { target: { on: 'element', selector: '#here' }, gesture: 'press' };
const NO_PAGE = 'the control "#here" has no place on screen: there is no page to show it on.';

describe('with no document', () => {
  it('there is none here', () => {
    expect(typeof document).toBe('undefined');
  });

  it('a pointer with every default is made, answers no place in a sentence, and is disposed', async () => {
    const pointer = createPointer();
    expect(await pointer.play(placement, () => undefined)).toEqual({ status: 'no-place', says: NO_PAGE, landed: true });
    expect(await pointer.wait(placement, 'w')).toEqual({ status: 'no-place', says: NO_PAGE });
    expect(pointer.point(placement, 'w')).toEqual({ status: 'no-place', says: NO_PAGE });
    pointer.clear();
    pointer.dispose();
  });

  it('whereOnPage with no root answers no place for a chart too', () => {
    expect(whereOnPage()({ target: { on: 'chart', locate: { locate: () => ({ found: false, reason: 'not-answered', words: 'x' }) } as never, question: { kind: 'value', channel: 'x', value: 1 }, element: '#c' }, gesture: 'press' }, 'first')).toEqual({
      found: false,
      status: 'no-place',
      says: 'the x value 1 has no place on screen: there is no page to show it on.',
    });
  });
});
