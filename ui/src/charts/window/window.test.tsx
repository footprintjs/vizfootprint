// @vitest-environment jsdom
/**
 * A CHART'S WINDOW (`./README.md`): read onto an axis, said on screen with a
 * reset, and the marks outside it clipped, never dropped.
 *
 * | part             | case                                                       | answer                                         |
 * |------------------|------------------------------------------------------------|------------------------------------------------|
 * | `windowSpan`     | numbers on a number axis, dates on a date axis             | the span, dates as epochs                      |
 * | `windowSpan`     | absent, the other kind, high end first, log low end <= 0   | `undefined`: the whole range is drawn          |
 * | `windowRefusal`  | the same cases                                             | nothing exactly where `windowSpan` answers a span, else the reason in words |
 * | `windowWordsNow` | not waiting / waiting with a window / waiting on the whole range | the core's words / … "; not recorded yet" / "the whole range is shown; not recorded yet" |
 * | `isWindowed`     | a window on a channel the chart draws, or not              | true / false                                   |
 * | `WindowNote`     | nothing to say / words without a reset / with a reset / a note only / waiting | nothing / the core's words only / words and a button / the note, no reset / the words end "not recorded yet" |
 * | `WindowKeys`     | waiting or not                                             | the plot's box carries `data-vzf="window-waiting"` only while it waits |
 * | `WindowClip`     | off / on                                                   | the children as they are / a nested svg box    |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WINDOW_WAITING_WORDS, WindowClip, WindowKeys, WindowNote, isWindowed, windowRefusal, windowSpan, windowWordsNow } from './index.js';

afterEach(cleanup);

describe('windowSpan', () => {
  it.each([
    ['numbers on a number axis', [60, 80], 'numbers', undefined, [60, 80]],
    ['dates on a date axis, as epochs', ['2026-05-01', '2026-05-03'], 'dates', undefined, [Date.parse('2026-05-01'), Date.parse('2026-05-03')]],
    ['a positive span on a log axis', [1, 10], 'numbers', 'log', [1, 10]],
    ['no window', undefined, 'numbers', undefined, undefined],
    ['dates on a number axis', ['2026-05-01', '2026-05-03'], 'numbers', undefined, undefined],
    ['numbers on a date axis', [1, 2], 'dates', undefined, undefined],
    ['text no date can be read from', ['soon', 'later'], 'dates', undefined, undefined],
    ['the high end first', [80, 60], 'numbers', undefined, undefined],
    ['an empty span', [5, 5], 'numbers', undefined, undefined],
    ['a log axis whose low end is not positive', [0, 10], 'numbers', 'log', undefined],
  ] as const)('%s', (_name, bounds, kind, transform, want) => {
    expect(windowSpan(bounds as never, kind, transform)).toEqual(want);
  });
});

describe('windowRefusal: why an axis draws no window, by the reading windowSpan makes', () => {
  it.each([
    ['numbers on a number axis', [60, 80], 'numbers', undefined, undefined],
    ['dates on a date axis', ['2026-05-01', '2026-05-03'], 'dates', undefined, undefined],
    ['a positive span on a log axis', [1, 10], 'numbers', 'log', undefined],
    ['a span from zero on a straight axis', [0, 10], 'numbers', 'linear', undefined],
    ['dates on a number axis', ['2026-05-01', '2026-05-03'], 'numbers', undefined, 'its axis places numbers, and the two bounds are not both numbers'],
    ['one number that is not finite', [1, Number.POSITIVE_INFINITY], 'numbers', undefined, 'its axis places numbers, and the two bounds are not both numbers'],
    ['numbers on a date axis', [1, 2], 'dates', undefined, 'its axis places dates, and the two bounds are not both dates'],
    ['text no date can be read from', ['2026-05-01', 'later'], 'dates', undefined, 'its axis places dates, and the two bounds are not both dates'],
    ['the high end first', [80, 60], 'numbers', undefined, 'the two bounds do not run low to high'],
    ['an empty span', [5, 5], 'numbers', undefined, 'the two bounds do not run low to high'],
    ['dates late to early', ['2026-05-03', '2026-05-01'], 'dates', undefined, 'the two bounds do not run low to high'],
    // the session takes this window (a range orders it, below a millisecond); the axis cannot draw it, and says why
    ['dates inside one millisecond', ['2026-05-01T00:00:00.0001Z', '2026-05-01T00:00:00.0009Z'], 'dates', undefined, 'its axis places dates by the millisecond, and the two bounds fall in one millisecond'],
    ['one date twice', ['2026-05-01', '2026-05-01'], 'dates', undefined, 'its axis places dates by the millisecond, and the two bounds fall in one millisecond'],
    ['a log axis whose low end is zero', [0, 10], 'numbers', 'log', 'a logarithmic axis has no place for a low end at or below zero'],
    ['a log axis whose low end is negative', [-1, 10], 'numbers', 'log', 'a logarithmic axis has no place for a low end at or below zero'],
    ['a log axis whose bounds also run high to low: said first', [10, -1], 'numbers', 'log', 'the two bounds do not run low to high'],
  ] as const)('%s', (_name, bounds, kind, transform, why) => {
    expect(windowRefusal(bounds as never, kind, transform)).toBe(why);
    // one reading: a span exactly where there is no refusal
    expect(windowSpan(bounds as never, kind, transform) === undefined).toBe(why !== undefined);
  });
});

describe('windowWordsNow', () => {
  it('is the core\'s words, and says a window that waits for its record is not recorded yet', () => {
    const shown = { shown: [{ channel: 'x', lo: 1, hi: 2 }] } as const;
    expect(windowWordsNow(shown, false)).toBe('showing x 1 – 2; nothing is filtered');
    expect(windowWordsNow(shown, true)).toBe('showing x 1 – 2; nothing is filtered; not recorded yet');
    expect(windowWordsNow({ shown: [] }, false)).toBe('');
    expect(windowWordsNow({ shown: [] }, true)).toBe('the whole range is shown; not recorded yet');
    expect(windowWordsNow({ ...shown, note: 'a note' }, true)).toBe(`showing x 1 – 2; nothing is filtered; a note; ${WINDOW_WAITING_WORDS}`);
  });
});

describe('isWindowed', () => {
  it('is true only for a window on a channel the chart draws', () => {
    expect(isWindowed(undefined, ['x'])).toBe(false);
    expect(isWindowed({ y: [1, 2] }, ['x'])).toBe(false);
    expect(isWindowed({ y: [1, 2] }, ['x', 'y'])).toBe(true);
  });
});

describe('WindowNote', () => {
  const inSvg = (node: JSX.Element) => render(<svg>{node}</svg>).container;

  it('draws nothing when there is nothing to say', () => {
    expect(inSvg(<WindowNote shown={[]} right={300} top={10} onReset={() => {}} />).querySelector('.vzf-window-note')).toBeNull();
  });

  it('says the words without a reset when the chart cannot record one', () => {
    const c = inSvg(<WindowNote shown={[{ channel: 'x', lo: 1, hi: 2 }]} right={300} top={10} />);
    expect(c.querySelector('.vzf-window-words')!.textContent).toBe('showing x 1 – 2; nothing is filtered');
    expect(c.querySelector('[role="button"]')).toBeNull();
  });

  it('says the view’s note with no reset while no window is drawn', () => {
    const c = inSvg(<WindowNote shown={[]} note={'the x window was set on "price"; x shows "rating" now, so it is not applied'} right={300} top={10} onReset={() => {}} />);
    expect(c.querySelector('.vzf-window-words')!.textContent).toBe('the x window was set on "price"; x shows "rating" now, so it is not applied');
    expect(c.querySelector('[role="button"]')).toBeNull();
  });

  it('draws a reset the brush leaves alone, pressed by a click, Enter or Space', () => {
    const onReset = vi.fn();
    const c = inSvg(<WindowNote shown={[{ channel: 'x', lo: 1, hi: 2 }]} right={300} top={10} onReset={onReset} />);
    const reset = screen.getByRole('button', { name: 'Reset the window: show the whole range' });
    expect(reset.classList.contains('vzf-axis-group')).toBe(true);
    expect(c.querySelector('.vzf-window-words')!.getAttribute('x')).toBe(String(300 - 44 - 8));
    fireEvent.click(reset);
    fireEvent.keyDown(reset, { key: 'Enter' });
    fireEvent.keyDown(reset, { key: ' ' });
    expect(onReset).toHaveBeenCalledTimes(3);
  });

  it('says a window that waits for its record is not recorded yet, with the reset still there; the whole range waiting is said too', () => {
    const c = inSvg(<WindowNote shown={[{ channel: 'x', lo: 1, hi: 2 }]} right={300} top={10} onReset={() => {}} waiting />);
    expect(c.querySelector('.vzf-window-words')!.textContent).toBe('showing x 1 – 2; nothing is filtered; not recorded yet');
    expect(c.querySelector('[role="button"]')).not.toBeNull();
    cleanup();
    const whole = inSvg(<WindowNote shown={[]} right={300} top={10} onReset={() => {}} waiting />);
    expect(whole.querySelector('.vzf-window-words')!.textContent).toBe('the whole range is shown; not recorded yet');
    expect(whole.querySelector('[role="button"]')).toBeNull();
    cleanup();
    expect(inSvg(<WindowNote shown={[]} right={300} top={10} waiting={false} />).querySelector('.vzf-window-note')).toBeNull();
  });
});

describe('WindowKeys', () => {
  const control = (waiting?: boolean): Element => render(
    <svg><WindowKeys channels={[{ channel: 'x', label: 'Price' }]} words="" left={10} top={5} right={110} bottom={65} onKeyDown={() => {}} {...(waiting === undefined ? {} : { waiting })} /></svg>,
  ).container.querySelector('.vzf-window-keys')!;

  it('the plot\'s box carries the waiting marker only while a window waits for its record', () => {
    expect(control().hasAttribute('data-vzf')).toBe(false);
    cleanup();
    expect(control(false).hasAttribute('data-vzf')).toBe(false);
    cleanup();
    const waiting = control(true);
    expect(waiting.getAttribute('data-vzf')).toBe('window-waiting');
    expect(['x', 'y', 'width', 'height'].map((k) => Number(waiting.getAttribute(k)))).toEqual([10, 5, 100, 60]);
  });
});

describe('WindowClip', () => {
  it('hands its children back as they are while no window is drawn', () => {
    const { container } = render(<svg><WindowClip on={false} left={10} top={5} right={110} bottom={55}><circle className="m" /></WindowClip></svg>);
    expect(container.querySelector('svg')!.innerHTML).toBe('<circle class="m"></circle>');
  });

  it('holds them in a nested svg over the plot box, at the coordinates they were placed at', () => {
    const { container } = render(<svg><WindowClip on left={10} top={5} right={110} bottom={55}><circle className="m" /></WindowClip></svg>);
    const clip = container.querySelector('svg.vzf-window-clip')!;
    expect([clip.getAttribute('x'), clip.getAttribute('y'), clip.getAttribute('width'), clip.getAttribute('height')]).toEqual(['10', '5', '100', '50']);
    expect(clip.getAttribute('viewBox')).toBe('10 5 100 50');
    expect(clip.getAttribute('overflow')).toBe('hidden');
    expect(clip.querySelector('circle.m')).not.toBeNull();
  });

  it('never draws a negative box', () => {
    const { container } = render(<svg><WindowClip on left={10} top={5} right={0} bottom={0}><g /></WindowClip></svg>);
    expect(container.querySelector('svg.vzf-window-clip')!.getAttribute('viewBox')).toBe('10 5 0 0');
  });
});
