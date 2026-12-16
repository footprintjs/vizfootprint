// @vitest-environment jsdom
/**
 * The rail: one tick per step, drawn by who wrote it; a flag on each
 * bookmarked step; the playhead on the step in view; behind now, the later
 * steps dim and now is a hollow dot. A slider for the keyboard and a screen
 * reader (the WAI-ARIA slider pattern), and a press or a drag seeks.
 *
 * | case                         | what the rail does                                               |
 * |------------------------------|------------------------------------------------------------------|
 * | at now                       | playhead on the last step, nothing dimmed, no hollow dot         |
 * | in the past                  | later steps dimmed, dashed line, hollow dot at now               |
 * | a writer the record omits    | `data-writer="unknown"`, never a person's tick                   |
 * | each key                     | seeks the step the pattern names; an end seeks nothing           |
 * | Alt / Ctrl / Meta + key      | left to the browser                                              |
 * | two keys before the answer   | each moves from the step shown: a refused seek leaves no target  |
 * | press, drag, release         | seeks the nearest step as it moves; nothing after the release    |
 * | a rail not laid out          | a press seeks nothing                                            |
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { timeTravelModel, type TimeTravelInput } from '../history/model.js';
import { TimeRail } from './TimeRail.js';
import type { BookmarkView, CommitView } from '../adapter/types.js';

afterEach(cleanup);

const ACTORS = ['user', 'agent', 'user', 'system', 'mystery', 'agent', 'user'];
const commit = (i: number): CommitView =>
  ({ id: `c${String(i + 1)}`, parent: i === 0 ? null : `c${String(i)}`, viewId: 'v', kind: 'point', field: 'f', value: i, actor: ACTORS[i % ACTORS.length], label: `select ${String(i + 1)}` }) as unknown as CommitView;
const line = (n: number): CommitView[] => Array.from({ length: n }, (_, i) => commit(i));
const SEVEN = line(7);
const FLAGS: BookmarkView[] = [{ label: 'first look', commitId: 'c2', ts: 1, by: 'user', madeAt: '' }];

function draw(input: Partial<TimeTravelInput> & { cursor: string | null }, onSeek = vi.fn()) {
  const explore = timeTravelModel({ commits: SEVEN, head: 'c7', bookmarks: FLAGS, ...input }).explore;
  const view = render(<TimeRail explore={explore} onSeek={onSeek} />);
  const slider = view.container.querySelector<HTMLElement>('[role="slider"]')!;
  return { ...view, slider, onSeek, explore };
}
const x = (el: Element | null): string | undefined => (el as HTMLElement | null)?.style.getPropertyValue('--vzf-x');
const ticks = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.vzf-rail-tick')];

describe('the ticks', () => {
  it('one tick per step, in order, each drawn by who wrote it; a step the record names no writer for is unknown', () => {
    const { container } = draw({ cursor: 'c7' });
    expect(ticks(container).map((t) => [t.dataset['commit'], t.dataset['writer']])).toEqual([
      ['c1', 'person'],
      ['c2', 'agent'],
      ['c3', 'person'],
      ['c4', 'system'],
      ['c5', 'unknown'],
      ['c6', 'agent'],
      ['c7', 'person'],
    ]);
    expect(ticks(container).map(x)).toEqual(['0', String(1 / 6), String(2 / 6), '0.5', String(4 / 6), String(5 / 6), '1']);
  });

  it('a bookmark is a flag on its own step only, and its name is in the tick’s hover text', () => {
    const { container } = draw({ cursor: 'c7' });
    expect([...container.querySelectorAll('[data-bookmark-flag]')].map((f) => f.getAttribute('data-bookmark-flag'))).toEqual(['c2']);
    expect(container.querySelector('[data-commit="c2"]')!.getAttribute('title')).toBe('Step 2 · by an agent · #c2 select 2 · ⚑ first look');
  });

  it('at now: the playhead is on the last step, nothing is dimmed, and there is no hollow dot', () => {
    const { container, slider } = draw({ cursor: 'c7' });
    expect(x(container.querySelector('[data-vzf="rail-playhead"]'))).toBe('1');
    expect(container.querySelector('[data-ahead]')).toBeNull();
    expect(container.querySelector('[data-vzf="rail-now"]')).toBeNull();
    expect(slider.dataset['past']).toBeUndefined();
    expect(container.querySelector('[data-cursor="true"]')!.getAttribute('data-commit')).toBe('c7');
  });

  it('in the past: the steps after the playhead dim, the line ahead is dashed, and now is a hollow dot at its own step', () => {
    const { container, slider } = draw({ cursor: 'c3' });
    expect(ticks(container).filter((t) => t.dataset['ahead'] === 'true').map((t) => t.dataset['commit'])).toEqual(['c4', 'c5', 'c6', 'c7']);
    expect(slider.dataset['past']).toBe('true');
    expect(x(container.querySelector('[data-vzf="rail-now"]'))).toBe('1');
    expect(x(container.querySelector('[data-vzf="rail-playhead"]'))).toBe(String(2 / 6));
    expect(x(container.querySelector('.vzf-rail-done'))).toBe(String(2 / 6));
  });

  it('no step in view: no playhead, no fill, no hollow dot — the rail marks nothing the model did not', () => {
    const { container } = draw({ cursor: null });
    expect(container.querySelector('[data-vzf="rail-playhead"]')).toBeNull();
    expect(container.querySelector('.vzf-rail-done')).toBeNull();
    expect(container.querySelector('[data-vzf="rail-now"]')).toBeNull();
  });

  it('another lane: the rail follows the cursor, and no hollow dot claims a now that is not on it', () => {
    const fork = [...line(3), { ...commit(3), id: 'x4', parent: 'c2' }] as CommitView[];
    const explore = timeTravelModel({ commits: fork, head: 'c3', cursor: 'x4' }).explore;
    const { container } = render(<TimeRail explore={explore} />);
    expect(ticks(container).map((t) => t.dataset['commit'])).toEqual(['c1', 'c2', 'x4']);
    expect(container.querySelector('[data-vzf="rail-now"]')).toBeNull();
    expect(container.querySelector('[data-head]')).toBeNull();
  });
});

describe('the slider', () => {
  it('is one tab stop with the slider’s role, range, value and value in words, and its keys described', () => {
    const { slider, container } = draw({ cursor: 'c3' });
    expect([slider.tabIndex, slider.getAttribute('aria-valuemin'), slider.getAttribute('aria-valuemax'), slider.getAttribute('aria-valuenow')]).toEqual([0, '1', '7', '3']);
    expect(slider.getAttribute('aria-label')).toBe('Step in view');
    expect(slider.getAttribute('aria-valuetext')).toBe('Step 3 of 7, by a person: select 3');
    const hint = container.ownerDocument.getElementById(slider.getAttribute('aria-describedby')!)!;
    expect(hint.textContent).toContain('Page Up and Page Down');
    expect(container.querySelectorAll('[tabindex]')).toHaveLength(1);
  });

  it('says what the rail is showing in its description when it is not the whole story', () => {
    const explore = timeTravelModel({ commits: SEVEN, head: 'c7', cursor: 'c7', pathCount: 2, pathName: 'main' }).explore;
    const { container } = render(<TimeRail explore={explore} />);
    const slider = container.querySelector('[role="slider"]')!;
    expect(container.ownerDocument.getElementById(slider.getAttribute('aria-describedby')!)!.textContent).toMatch(/^7 of 7 steps · path “main” of 2\. Left or Down/);
  });

  // the WAI-ARIA slider table, from step 4 of 7: where each key lands
  const KEYS: [string, string | null][] = [
    ['ArrowLeft', 'c3'],
    ['ArrowDown', 'c3'],
    ['ArrowRight', 'c5'],
    ['ArrowUp', 'c5'],
    ['PageDown', 'c1'],
    ['PageUp', 'c7'],
    ['Home', 'c1'],
    ['End', 'c7'],
  ];
  it.each(KEYS)('%s from step 4 seeks %s, and goes no further up the page', (key, target) => {
    const outer = vi.fn();
    const explore = timeTravelModel({ commits: SEVEN, head: 'c7', cursor: 'c4' }).explore;
    const onSeek = vi.fn();
    const { container } = render(
      <div onKeyDown={outer}>
        <TimeRail explore={explore} onSeek={onSeek} />
      </div>,
    );
    const handled = fireEvent.keyDown(container.querySelector('[role="slider"]')!, { key });
    expect(onSeek).toHaveBeenCalledWith(target);
    expect(handled, 'the browser does not also scroll').toBe(false);
    expect(outer).not.toHaveBeenCalled();
  });

  it('a key at an end seeks nothing, but is still the rail’s', () => {
    const { slider, onSeek } = draw({ cursor: 'c7' });
    expect(fireEvent.keyDown(slider, { key: 'End' })).toBe(false);
    expect(fireEvent.keyDown(slider, { key: 'ArrowRight' })).toBe(false);
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('with Alt, Ctrl or Meta, or a key that is not the rail’s, the key is left alone', () => {
    const { slider, onSeek } = draw({ cursor: 'c4' });
    for (const mod of ['altKey', 'ctrlKey', 'metaKey']) expect(fireEvent.keyDown(slider, { key: 'ArrowLeft', [mod]: true })).toBe(true);
    expect(fireEvent.keyDown(slider, { key: 'Enter' })).toBe(true);
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('a key moves from the step the rail shows: a seek that brought no new state leaves no phantom target', () => {
    // a polled view whose seek was refused or never arrived: no new model comes back
    const { slider, onSeek, rerender } = draw({ cursor: 'c2' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(onSeek.mock.calls).toEqual([['c3'], ['c3']]); // never c4 while the rail still shows c2
    // the session answered: the cursor is at c3 now, and the next key moves from there
    rerender(<TimeRail explore={timeTravelModel({ commits: SEVEN, head: 'c7', cursor: 'c3' }).explore} onSeek={onSeek} />);
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(onSeek).toHaveBeenLastCalledWith('c4');
  });

  it('a repeated press retries a seek that failed', () => {
    const { slider, onSeek } = draw({ cursor: 'c2' });
    fireEvent.keyDown(slider, { key: 'End' });
    fireEvent.keyDown(slider, { key: 'End' });
    expect(onSeek.mock.calls).toEqual([['c7'], ['c7']]);
  });

  it.each([null, 'gone'])('a cursor outside the rail (%s) has an explicit no-step value and stays keyboard reachable', cursor => {
    const { container, slider, onSeek } = draw({ cursor });
    expect([slider.tabIndex, slider.getAttribute('aria-valuemin'), slider.getAttribute('aria-valuenow'), slider.getAttribute('aria-valuemax')]).toEqual([0, '0', '0', '7']);
    expect(slider.getAttribute('aria-valuetext')).toBe(cursor === null ? 'No step in view' : 'No step in view: the cursor is not among the recorded steps');
    expect(container.querySelector('[data-vzf="rail-playhead"], [data-cursor="true"]')).toBeNull();
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(onSeek).toHaveBeenCalledWith('c6'); // the stop is now's step, c7
  });

  it('a rail with no seek door takes the key and seeks nothing', () => {
    const explore = timeTravelModel({ commits: SEVEN, head: 'c7', cursor: 'c4' }).explore;
    const { container } = render(<TimeRail explore={explore} />);
    expect(fireEvent.keyDown(container.querySelector('[role="slider"]')!, { key: 'Home' })).toBe(false);
  });
});

/**
 * A pointer event with its coordinates: jsdom has no PointerEvent, so it is a
 * MouseEvent of the pointer type (React reads `clientX` and `button` off it)
 * with the pointer id added.
 */
const pointer = (el: Element, type: string, init: { clientX?: number; button?: number; ctrlKey?: boolean; pointerId?: number } = {}): void => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: init.clientX ?? 0, button: init.button ?? 0, ctrlKey: init.ctrlKey ?? false });
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  el.dispatchEvent(event);
};

describe('press and drag', () => {
  /** Lay the track out 600 px wide from x = 100. */
  const layOut = (container: HTMLElement, width = 600): void => {
    const track = container.querySelector<HTMLElement>('.vzf-rail-track')!;
    track.getBoundingClientRect = () => ({ left: 100, width, top: 0, height: 44, right: 100 + width, bottom: 44, x: 100, y: 0, toJSON: () => ({}) });
  };

  it('a press seeks the nearest step, a drag seeks each step it crosses, and a move after the release seeks nothing', () => {
    const { container, slider, onSeek } = draw({ cursor: 'c7' });
    layOut(container);
    const capture = vi.fn();
    slider.setPointerCapture = capture;
    pointer(slider, 'pointerdown', { button: 0, clientX: 100 + 0.36 * 600, pointerId: 3 }); // nearest c3 (0.333)
    expect(onSeek).toHaveBeenLastCalledWith('c3');
    expect(capture).toHaveBeenCalledWith(3);
    expect(document.activeElement).toBe(slider);
    pointer(slider, 'pointermove', { clientX: 100 + 0.37 * 600, pointerId: 3 }); // still c3: no second seek
    pointer(slider, 'pointermove', { clientX: 100 + 0.52 * 600, pointerId: 3 }); // c4
    pointer(slider, 'pointermove', { clientX: 900, pointerId: 3 }); // past the right end: back to c7, the step still drawn in view
    expect(onSeek.mock.calls.map((c) => c[0])).toEqual(['c3', 'c4', 'c7']);
    pointer(slider, 'pointerup', { pointerId: 3 });
    pointer(slider, 'pointermove', { clientX: 100, pointerId: 3 });
    expect(onSeek).toHaveBeenCalledTimes(3);
    // a new press asks again, even for the step the last drag asked for: a seek that failed is retried
    pointer(slider, 'pointerdown', { button: 0, clientX: 100 + 0.36 * 600 });
    expect(onSeek.mock.calls.map((c) => c[0])).toEqual(['c3', 'c4', 'c7', 'c3']);
  });

  it('a press on the step already in view seeks nothing; a cancelled drag ends the drag', () => {
    const { container, slider, onSeek } = draw({ cursor: 'c1' });
    layOut(container);
    pointer(slider, 'pointerdown', { button: 0, clientX: 90 }); // before the left end: c1, already in view
    expect(onSeek).not.toHaveBeenCalled();
    pointer(slider, 'pointercancel');
    pointer(slider, 'pointermove', { clientX: 700 });
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('only the main button seeks, without Ctrl (a Mac\'s menu), and a rail not laid out names no step', () => {
    const { container, slider, onSeek } = draw({ cursor: 'c1' });
    layOut(container);
    pointer(slider, 'pointerdown', { button: 2, clientX: 700 });
    pointer(slider, 'pointerdown', { ctrlKey: true, clientX: 700 });
    pointer(slider, 'pointermove', { clientX: 400 });
    expect(onSeek).not.toHaveBeenCalled();
    layOut(container, 0);
    pointer(slider, 'pointerdown', { button: 0, clientX: 700 });
    expect(onSeek).not.toHaveBeenCalled();
  });
});

describe('an empty rail', () => {
  it('says there are no commits yet only of an empty log, and is no slider', () => {
    const { container } = render(<TimeRail explore={timeTravelModel({ commits: [], cursor: null, head: null }).explore} />);
    expect(container.querySelector('[role="slider"]')).toBeNull();
    expect(container.querySelector('[data-vzf="timeline"]')!.textContent).toContain('no commits yet — select a mark or make a recorded change');
  });
});

it('distinguishes an entirely hidden path from an empty history at compact width', () => {
  const { explore } = timeTravelModel({ commits: SEVEN, head: 'c7', cursor: 'c7', skip: () => true });
  const rail = render(<TimeRail explore={explore} shortHint />);
  expect(rail.getByText('Hidden').getAttribute('aria-hidden')).toBe('true');
  expect(rail.getByText('All steps on this path are hidden')).toBeTruthy();
});
