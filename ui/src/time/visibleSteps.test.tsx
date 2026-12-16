// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { historyActions, timeTravelOf, type SessionView } from '../history/index.js';
import { skip, state, writing, written } from '../history/fork.test.helper.js';
import { TimeTravelBar } from './TimeTravelBar.js';
import { keyFromGap } from './railKeys.js';
import { useTimeTravel, type TimeTravel } from './useTimeTravel.js';

afterEach(cleanup);

it('keeps both arrows, drag targets, names and navigation controls on the same visible path', () => {
  const ask = vi.fn();
  const props = { model: timeTravelOf(state, { skip }), onSeek: ask, showBookmark: false };
  const bar = render(<TimeTravelBar {...props} buttonProps={{ back: { name: 'older', 'aria-label': 'Previous finding', 'data-testid': 'previous' } }} />);
  expect(screen.getByTestId('previous').getAttribute('name')).toBe('older');
  expect(screen.queryByLabelText('Bookmark this step')).toBeNull();
  const slider = screen.getByRole('slider');
  expect(slider.getAttribute('aria-valuetext')).toContain('hidden');
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Tab']) fireEvent.keyDown(slider, { key });
  fireEvent.click(screen.getByLabelText('Previous finding'));
  fireEvent.click(screen.getByLabelText('Step forward'));
  expect(ask.mock.calls.flat()).toEqual(['last', 'start', 'start', 'last', 'start', 'last']);
  bar.rerender(<TimeTravelBar model={timeTravelOf(state, { skip: () => true })} />);
  expect(screen.queryByRole('slider')).toBeNull();
  expect(screen.getByTitle('All steps on this path are hidden')).toBeTruthy();
  expect(keyFromGap(2, 0, 'ArrowLeft')).toBeNull();
  expect(keyFromGap(2, 2, 'ArrowRight')).toBeNull();
  expect(keyFromGap(25, 12, 'PageUp')).toBe(21);
  expect(keyFromGap(25, 12, 'PageDown')).toBe(2);
});

it('standing on a hidden step, the bar says where that is, and that it is now when it is', () => {
  const at = (cursor: string, hidden: string) => timeTravelOf({ ...state, cursor }, { skip: (c) => c.id === hidden });
  const { container, rerender } = render(<TimeTravelBar model={at('inner', 'inner')} viewingPast />);
  const words = (hook: string): string => container.querySelector(hook)!.textContent!;
  expect(words('.vzf-timebar-step')).toBe('After 1');
  expect(container.querySelector('[data-vzf="step-count"]')!.getAttribute('title')).toBe('After step 1 of 2. The current step is hidden on this rail');
  // the newest step is the hidden one: the reader stands at now, and nothing is behind it
  rerender(<TimeTravelBar model={at('last', 'last')} />);
  expect(words('.vzf-timebar-step')).toBe('After 2');
  expect(words('.vzf-timebar-position')).toBe('Now');
});

it('standing on a note the rail leaves off, the bar shows the step it was written at, and the first press back moves the charts', () => {
  const ask = vi.fn();
  const { container } = render(<TimeTravelBar model={timeTravelOf(written, { skip: writing })} onSeek={ask} />);
  const words = (hook: string): string => container.querySelector(hook)!.textContent!;
  expect(words('.vzf-timebar-step')).toBe('Step 2');
  expect(words('.vzf-timebar-position')).toBe('Now');
  fireEvent.click(screen.getByLabelText('Step back'));
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' });
  expect(ask.mock.calls.flat()).toEqual(['pick-flag', 'pick-flag']); // after the note and the bookmark, so both stay with the step
});

it('before the words of the newest step, the bar does not say now, and every way forward goes after them', () => {
  const ask = vi.fn();
  const bar = (cursor: string) => <TimeTravelBar model={timeTravelOf({ ...written, cursor }, { skip: writing })} viewingPast={cursor !== 'split-note'} onSeek={ask} />;
  const { container, rerender } = render(bar('split')); // a link names the step itself; its note is ahead
  const words = (hook: string): string => container.querySelector(hook)!.textContent!;
  const slider = screen.getByRole('slider');
  expect(words('.vzf-timebar-step')).toBe('Step 2');
  expect(words('.vzf-timebar-position')).toContain('Viewing the past');
  expect(words('.vzf-timebar-position')).not.toContain('behind now'); // no step is between them, only words
  expect(slider.getAttribute('aria-valuetext')).toBe('Step 2 of 2, by an agent: x = region');
  const track = container.querySelector<HTMLElement>('.vzf-rail-track')!;
  track.getBoundingClientRect = () => ({ left: 0, width: 100, top: 0, height: 44, right: 100, bottom: 44, x: 0, y: 0, toJSON: () => ({}) });
  const press = (): void => { slider.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 100, button: 0 })); };
  fireEvent.click(screen.getByLabelText('Step forward'));
  fireEvent.keyDown(slider, { key: 'End' });
  press();
  expect(ask.mock.calls.flat()).toEqual(['split-note', 'split-note', 'split-note']);
  // after them there is nothing ahead, and the same press asks for nothing
  rerender(bar('split-note'));
  expect(words('.vzf-timebar-position')).toBe('Now');
  expect(slider.getAttribute('aria-valuetext')).toBe('Step 2 of 2, by an agent: x = region, now');
  fireEvent.keyDown(slider, { key: 'End' });
  press();
  expect(ask).toHaveBeenCalledTimes(3);
});

it.each(['pick', 'pick-note'])('on the first step with words ahead (%s), a key that goes back asks for nothing, and one that goes forward goes to the next step', (cursor) => {
  const ask = vi.fn();
  render(<TimeTravelBar model={timeTravelOf({ ...written, cursor }, { skip: writing })} viewingPast onSeek={ask} />);
  const slider = screen.getByRole('slider');
  for (const key of ['ArrowLeft', 'ArrowDown', 'PageDown', 'Home']) fireEvent.keyDown(slider, { key });
  expect(ask).not.toHaveBeenCalled(); // the words written at the step are ahead of it, and back is not the way to them
  for (const key of ['ArrowRight', 'ArrowUp', 'PageUp', 'End']) fireEvent.keyDown(slider, { key });
  expect(ask.mock.calls.flat()).toEqual(['split-note', 'split-note', 'split-note', 'split-note']);
});

it('on a rail of one step, only a key that goes forward goes on to the words written at it', () => {
  const ask = vi.fn();
  const only = { ...written, commits: written.commits.slice(0, 2), bookmarks: [], head: 'pick-note', cursor: 'pick' };
  render(<TimeTravelBar model={timeTravelOf(only, { skip: writing })} viewingPast onSeek={ask} />);
  for (const key of ['Home', 'ArrowLeft', 'End', 'ArrowRight']) fireEvent.keyDown(screen.getByRole('slider'), { key });
  expect(ask.mock.calls.flat()).toEqual(['pick-note', 'pick-note']);
});

it('the bookmark dialog names the step in view, also from the note written at it', () => {
  render(<TimeTravelBar model={timeTravelOf(written, { skip: writing })} />);
  fireEvent.click(screen.getByLabelText('Bookmark this step'));
  expect(document.querySelector('.vzf-bookmark-target')?.textContent).toBe('marks step 2 — x = region');
});

it('routes hook actions through the projected targets and native bookmark acknowledgement', async () => {
  const seek = vi.fn(async () => ({ ok: true }));
  const view = {
    getState: () => state, subscribe: () => () => {}, seek,
    tryBookmark: vi.fn(async () => ({ ok: false, sentence: 'Name in use' })),
  } as unknown as SessionView;
  let time!: TimeTravel;
  function Bar({ all }: { all: boolean }) {
    time = useTimeTravel(view, { skip: all ? () => true : skip });
    return <TimeTravelBar {...time} />;
  }
  const page = render(<Bar all={false} />);
  const model = timeTravelOf(state, { skip });
  const custom = historyActions(view, model.explore);
  expect(time.model).toEqual(model);
  await custom.onStepBack();
  await custom.onStepForward();
  fireEvent.click(screen.getByLabelText('Step back'));
  fireEvent.click(screen.getByLabelText('Step forward'));
  await time.onStepBack();
  await time.onStepForward();
  expect(await time.onNameBookmark('name')).toMatchObject({ ok: false, sentence: 'Name in use' });
  page.rerender(<Bar all />);
  await time.onStepForward();
  expect(seek.mock.calls.flat()).toEqual(['start', 'last', 'start', 'last', 'start', 'last']);
});
