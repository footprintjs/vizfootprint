// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { mapPollState, type SessionView } from '../adapter/sessionView.js';
import type { CommitView } from '../adapter/types.js';
import { timeTravelModel } from './model.js';
import { TimeTravelBar } from './TimeTravelBar.js';
import { keyFromGap } from './visibleSteps.js';
import { useTimeTravel, type TimeTravel } from './useTimeTravel.js';

afterEach(cleanup);
const state = mapPollState({
  records: ['start', 'inner', 'last', 'other'].map((id, i) => ({
    id, parent: i === 0 ? null : i === 1 ? 'start' : 'inner',
    viewId: 'chart', kind: 'point', field: 'category', value: id, cause: { requestedBy: 'user' },
  })),
  cursor: 'inner', head: 'last', bookmarks: [{ label: 'Named', commitId: 'inner', ts: 1, by: 'user', madeAt: '2026-01-01' }],
});
const skip = (c: CommitView) => c.id === 'inner';
const rail = (cursor: string | null) => timeTravelModel({ ...state, cursor, skip });

it('keeps ancestry, bookmark targets and real commit ids across a hidden step', () => {
  const result = rail('inner');
  expect(result.explore).toMatchObject({
    coverage: { hidden: 1, total: 4, shown: 2 }, at: null, cursorGap: 1, back: 'start', forward: 'last',
    bars: [{ id: 'start', ahead: false, bookmarked: false }, { id: 'last', ahead: true, bookmarked: false }],
  });
  expect(result.present.stops[0]?.target).toBe('inner');
  expect(rail('last').explore).toMatchObject({ at: 2, back: 'start', forward: null });
  expect(rail('other').explore).toMatchObject({ coverage: { offLane: true }, back: 'start', forward: null });
  expect(rail('start').explore).toMatchObject({ behind: 1, forward: 'last', back: null });
  expect(rail(null).explore).toMatchObject({ back: null, forward: null });
  expect(rail('gone').explore.coverage.cursorMissing).toBe(true);
});

it('keeps both arrows, drag targets, names and navigation controls on the same visible path', () => {
  const ask = vi.fn();
  const props = { model: rail('inner'), onSeek: ask, showBookmark: false };
  const bar = render(<TimeTravelBar {...props} buttonProps={{ back: { name: 'older', 'aria-label': 'Previous finding', 'data-testid': 'previous' } }} />);
  expect(screen.getByTestId('previous').getAttribute('name')).toBe('older');
  expect(screen.queryByLabelText('Bookmark this step')).toBeNull();
  const slider = screen.getByRole('slider');
  expect(slider.getAttribute('aria-valuetext')).toContain('hidden');
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Tab']) fireEvent.keyDown(slider, { key });
  fireEvent.click(screen.getByLabelText('Previous finding'));
  fireEvent.click(screen.getByLabelText('Step forward'));
  expect(ask.mock.calls.flat()).toEqual(['last', 'start', 'start', 'last', 'start', 'last']);
  bar.rerender(<TimeTravelBar model={timeTravelModel({ ...state, skip: () => true })} />);
  expect(screen.queryByRole('slider')).toBeNull();
  expect(screen.getByTitle('All steps on this path are hidden')).toBeTruthy();
  expect(keyFromGap(2, 0, 'ArrowLeft')).toBeNull();
  expect(keyFromGap(2, 2, 'ArrowRight')).toBeNull();
  expect(keyFromGap(25, 12, 'PageUp')).toBe(21);
  expect(keyFromGap(25, 12, 'PageDown')).toBe(2);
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
  await time.onStepBack();
  await time.onStepForward();
  expect(await time.onNameBookmark('name')).toMatchObject({ ok: false, sentence: 'Name in use' });
  page.rerender(<Bar all />);
  await time.onStepForward();
  expect(seek.mock.calls.flat()).toEqual(['start', 'last']);
});
