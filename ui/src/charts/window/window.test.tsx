// @vitest-environment jsdom
/**
 * A CHART'S WINDOW (`./README.md`): read onto an axis, said on screen with a
 * reset, and the marks outside it clipped, never dropped.
 *
 * | part             | case                                                       | answer                                         |
 * |------------------|------------------------------------------------------------|------------------------------------------------|
 * | `windowSpan`     | numbers on a number axis, dates on a date axis             | the span, dates as epochs                      |
 * | `windowSpan`     | absent, the other kind, high end first, log low end <= 0   | `undefined`: the whole range is drawn          |
 * | `isWindowed`     | a window on a channel the chart draws, or not              | true / false                                   |
 * | `windowNoteWords`| drawn, undrawn, both, neither                              | the sentence; `''` for neither                 |
 * | `WindowNote`     | nothing to say / words without a reset / with a reset      | nothing / words only / words and a button      |
 * | `WindowClip`     | off / on                                                   | the children as they are / a nested svg box    |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WindowClip, WindowNote, isWindowed, windowNoteWords, windowSpan } from './index.js';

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

describe('isWindowed', () => {
  it('is true only for a window on a channel the chart draws', () => {
    expect(isWindowed(undefined, ['x'])).toBe(false);
    expect(isWindowed({ y: [1, 2] }, ['x'])).toBe(false);
    expect(isWindowed({ y: [1, 2] }, ['x', 'y'])).toBe(true);
  });
});

describe('windowNoteWords', () => {
  it('says what is shown, what could not be drawn, both, or nothing', () => {
    expect(windowNoteWords([{ channel: 'x', from: '60', to: '80' }])).toBe('zoomed in: showing x 60 – 80; nothing is filtered');
    expect(windowNoteWords([{ channel: 'x', from: '1', to: '2' }, { channel: 'y', from: '3', to: '4' }])).toBe('zoomed in: showing x 1 – 2 and y 3 – 4; nothing is filtered');
    expect(windowNoteWords([], ['y'])).toBe('a window on y could not be drawn, so the whole range is shown');
    expect(windowNoteWords([{ channel: 'x', from: '1', to: '2' }], ['y'])).toBe('zoomed in: showing x 1 – 2; nothing is filtered; a window on y could not be drawn, so the whole range is shown');
    expect(windowNoteWords([])).toBe('');
  });
});

describe('WindowNote', () => {
  const inSvg = (node: JSX.Element) => render(<svg>{node}</svg>).container;

  it('draws nothing when there is nothing to say', () => {
    expect(inSvg(<WindowNote shown={[]} right={300} top={10} onReset={() => {}} />).querySelector('.vzf-window-note')).toBeNull();
  });

  it('says the words without a reset when the chart cannot record one', () => {
    const c = inSvg(<WindowNote shown={[{ channel: 'x', from: '1', to: '2' }]} right={300} top={10} />);
    expect(c.querySelector('.vzf-window-words')!.textContent).toBe('zoomed in: showing x 1 – 2; nothing is filtered');
    expect(c.querySelector('[role="button"]')).toBeNull();
  });

  it('draws a reset the brush leaves alone, pressed by a click, Enter or Space', () => {
    const onReset = vi.fn();
    const c = inSvg(<WindowNote shown={[{ channel: 'x', from: '1', to: '2' }]} right={300} top={10} onReset={onReset} />);
    const reset = screen.getByRole('button', { name: 'Reset the zoom: show the whole range' });
    expect(reset.classList.contains('vzf-axis-group')).toBe(true);
    expect(c.querySelector('.vzf-window-words')!.getAttribute('x')).toBe(String(300 - 44 - 8));
    fireEvent.click(reset);
    fireEvent.keyDown(reset, { key: 'Enter' });
    fireEvent.keyDown(reset, { key: ' ' });
    expect(onReset).toHaveBeenCalledTimes(3);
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
