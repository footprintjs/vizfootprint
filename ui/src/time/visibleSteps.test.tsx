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
