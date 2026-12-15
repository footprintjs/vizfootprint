// @vitest-environment jsdom
/**
 * The time bar: the seeking controls on the left, always; on the right only
 * what applies at the moment. Every control wears the one control style.
 *
 * | moment                        | the right side                                               |
 * |-------------------------------|--------------------------------------------------------------|
 * | at now, one path, no Present  | not drawn at all                                             |
 * | viewing the past              | "n steps behind now" + Return to now                         |
 * | a story of several paths      | what the rail is showing, in words                           |
 * | Present given, bookmarks here | Present                                                      |
 * | Present given, none here      | Present, off, saying why (name one, or switch paths)         |
 * | presenting                    | Stop presenting; no past chip; naming a bookmark is off      |
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { RawBar } from './rawBar.test.helper.js';
import { TimeTravelBar } from './TimeTravelBar.js';
import { timeTravelModel } from '../history/model.js';
import type { BookmarkView, CommitView } from '../adapter/types.js';

afterEach(cleanup);

const commit = (id: string, parent: string | null, actor = 'user'): CommitView =>
  ({ id, parent, viewId: 'v', kind: 'point', field: 'f', value: id, actor, label: `select ${id}` }) as unknown as CommitView;
const LINE = [commit('c1', null), commit('c2', 'c1', 'agent'), commit('c3', 'c2')];
const FLAG: BookmarkView[] = [{ label: 'first look', commitId: 'c2', ts: 1, by: 'user', madeAt: '' }];

const right = (container: HTMLElement): HTMLElement | null => container.querySelector('[data-vzf="time-now"]');

describe('the left side: moving through time, always in the same place', () => {
  it('step back, step forward, "Step n of N", the rail and the bookmark button, in that order, in one group', () => {
    const { container } = render(<RawBar commits={LINE} cursor="c2" head="c3" />);
    const group = screen.getByRole('group', { name: 'Time travel' });
    const parts = [...group.children].map((el) => el.getAttribute('data-step') ?? el.getAttribute('data-vzf') ?? el.className);
    expect(parts).toEqual(['back', 'forward', 'step-count', 'vzf-sr-only', 'timeline', 'bookmark-open']);
    expect(container.querySelector('[data-vzf="step-count"]')!.textContent).toBe('Step 2of 3');
    expect(screen.getByRole('button', { name: 'Step back' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Step forward' })).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Step in view' })).toBeTruthy();
  });

  it('the step buttons are off where there is nowhere to go, and call the host where there is', () => {
    const onStepBack = vi.fn();
    const onStepForward = vi.fn();
    render(<RawBar commits={LINE} cursor="c3" head="c3" onStepBack={onStepBack} onStepForward={onStepForward} />);
    const back = screen.getByRole('button', { name: 'Step back' }) as HTMLButtonElement;
    const forward = screen.getByRole('button', { name: 'Step forward' }) as HTMLButtonElement;
    expect([back.disabled, forward.disabled]).toEqual([false, true]);
    fireEvent.click(back);
    expect(onStepBack).toHaveBeenCalledTimes(1);
    cleanup();
    render(<RawBar commits={LINE} cursor="c1" head="c3" onStepForward={onStepForward} />);
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(onStepForward).toHaveBeenCalledTimes(1);
  });

  it('a seek from the rail reaches the host', () => {
    const onSeek = vi.fn();
    render(<RawBar commits={LINE} cursor="c3" head="c3" onSeek={onSeek} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' });
    expect(onSeek).toHaveBeenCalledWith('c1');
  });

  it('a step not in view says "No step"; an empty log draws no count', () => {
    const { container } = render(<RawBar commits={LINE} cursor="gone" head="c3" />);
    expect(container.querySelector('.vzf-timebar-step')!.textContent).toBe('No step');
    cleanup();
    const empty = render(<RawBar commits={[]} cursor={null} head={null} />);
    expect(empty.container.querySelector('[data-vzf="step-count"]')).toBeNull();
  });

  it('every control in the bar wears the one control style', () => {
    const { container } = render(<RawBar commits={LINE} cursor="c1" head="c3" bookmarks={FLAG} viewingPast onPresent={vi.fn()} />);
    const buttons = [...container.querySelectorAll('button')];
    expect(buttons.length).toBe(5);
    for (const b of buttons) expect(b.classList.contains('vzf-control'), b.outerHTML.slice(0, 60)).toBe(true);
    expect(container.querySelectorAll('.vzf-control-icon')).toHaveLength(3);
    expect(container.querySelectorAll('.vzf-control-primary')).toHaveLength(1);
  });
});

describe('the right side: only what applies at the moment', () => {
  it('at now, on the only path, with no Present: not drawn at all', () => {
    const { container } = render(<RawBar commits={LINE} cursor="c3" head="c3" />);
    expect(right(container)).toBeNull();
  });

  it('viewing the past: how far behind now, and Return to now; back at now, both go', () => {
    const onReturnToNow = vi.fn();
    const model = (cursor: string) => timeTravelModel({ commits: LINE, head: 'c3', cursor });
    const { container, rerender } = render(<TimeTravelBar model={model('c1')} viewingPast onReturnToNow={onReturnToNow} />);
    expect(container.querySelector('[data-vzf="past-mark"]')!.firstChild!.textContent).toBe('2 steps behind now');
    expect(container.querySelector('[data-vzf="past-mark"]')!.getAttribute('role')).toBe('status');
    fireEvent.click(screen.getByRole('button', { name: 'Return to now' }));
    expect(onReturnToNow).toHaveBeenCalledTimes(1);
    rerender(<TimeTravelBar model={model('c3')} viewingPast={false} onReturnToNow={onReturnToNow} />);
    expect(right(container)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Return to now' })).toBeNull();
  });

  it('a story of several paths: what the rail is showing is said, quietly, on the right', () => {
    const { container } = render(<RawBar commits={LINE} cursor="c3" head="c3" branches={[{ tip: 'c3', length: 3, actor: 'user', active: true }, { tip: 'x', length: 1, actor: 'agent', active: false }]} pathName="main" />);
    expect(within(right(container)!).getByText('3 of 3 steps · path “main” of 2').getAttribute('data-vzf')).toBe('rail-scope');
  });

  it('Present: drawn only when the host can present, and it hands the show to the host', () => {
    const onPresent = vi.fn();
    const { container, rerender } = render(<RawBar commits={LINE} cursor="c3" head="c3" bookmarks={FLAG} />);
    expect(container.querySelector('[data-vzf="present"]')).toBeNull();
    rerender(<RawBar commits={LINE} cursor="c3" head="c3" bookmarks={FLAG} onPresent={onPresent} />);
    const present = screen.getByRole('button', { name: 'Present' });
    expect(present.hasAttribute('aria-disabled')).toBe(false);
    expect(present.title).toBe('Present the bookmarks, in story order');
    fireEvent.click(present);
    expect(onPresent).toHaveBeenCalledTimes(1);
  });

  it('Present with no bookmark on this path is off, stays focusable, and says what to do instead', () => {
    const onPresent = vi.fn();
    render(<RawBar commits={LINE} cursor="c3" head="c3" onPresent={onPresent} />);
    const present = screen.getByRole('button', { name: /Present/ });
    expect(present.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(present.getAttribute('aria-describedby')!)!.textContent).toBe('Name a bookmark first: the bookmarks are the slides.');
    fireEvent.click(present);
    expect(onPresent).not.toHaveBeenCalled();
    cleanup();
    const fork = [...LINE, commit('x', 'c1')];
    render(<RawBar commits={fork} cursor="c3" head="c3" bookmarks={[{ label: 'over there', commitId: 'x', ts: 1, by: 'user', madeAt: '' }]} onPresent={onPresent} />);
    expect(screen.getByRole('button', { name: /Present/ }).title).toBe('Your bookmarks are on another path: switch to it to present them.');
  });

  it('presenting: Present becomes the way out, the past chip goes, and naming a bookmark is off', () => {
    const onStopPresenting = vi.fn();
    const { container } = render(<RawBar commits={LINE} cursor="c1" head="c3" bookmarks={FLAG} viewingPast presenting onPresent={vi.fn()} onStopPresenting={onStopPresenting} />);
    expect(screen.queryByRole('button', { name: 'Present' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop presenting' }));
    expect(onStopPresenting).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-vzf="past-mark"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Return to now' })).toBeNull();
    expect((container.querySelector('[data-vzf="bookmark-open"]') as HTMLButtonElement).disabled).toBe(true);
    expect(container.querySelector('[data-vzf="time-travel-bar"]')!.getAttribute('data-presenting')).toBe('true');
  });

  it('presenting with no door out still draws the way out, and pressing it is safe', () => {
    render(<RawBar commits={LINE} cursor="c3" head="c3" presenting />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop presenting' }));
  });

  it('a host that gives no doors gets a bar whose buttons are safe to press', () => {
    const { container } = render(<RawBar commits={LINE} cursor="c2" head="c3" bookmarks={FLAG} viewingPast onPresent={undefined} />);
    for (const b of container.querySelectorAll<HTMLButtonElement>('[data-step], [data-vzf="return-now"]')) fireEvent.click(b);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' });
  });

  it('the count behind now is said only by the model: a past the rail cannot count says no number', () => {
    const model = timeTravelModel({ commits: LINE, head: 'c3', cursor: 'c3' });
    const { container } = render(<TimeTravelBar model={{ ...model, explore: { ...model.explore, behind: null } }} viewingPast />);
    expect(container.querySelector('[data-vzf="past-mark"]')!.firstChild!.textContent).toBe('Viewing the past');
  });
});

describe('what is gone', () => {
  it('no Explore/Present switch, no jump box, no black strip of bars', () => {
    const { container } = render(<RawBar commits={LINE} cursor="c2" head="c3" bookmarks={FLAG} viewingPast onPresent={vi.fn()} />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByText('Explore')).toBeNull();
    expect(container.querySelector('input')).toBeNull();
    expect(screen.queryByLabelText('commit number')).toBeNull();
    expect(container.querySelector('.vzf-tl-dot, .vzf-timeline, .vzf-mode-toggle')).toBeNull();
  });
});
