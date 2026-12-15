// @vitest-environment jsdom
// Case                 Visible past banner                  Count for the other table
// Earlier wire reason  Known explanation                    Judged as served
// Future wire reason   Named table with no reason disclosed  Judged as served
// No entry             Ordinary past banner                  Judged as served
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { mapPollState, type RawPollState, type SessionView } from '../adapter/sessionView.js';
import type { SessionViewState } from '../adapter/types.js';
import { TimeTravelBar } from './TimeTravelBar.js';
import { timeTravelModel } from '../history/model.js';
import { useTimeTravel, type TimeTravel } from './useTimeTravel.js';

afterEach(cleanup);

const RAW: RawPollState = {
  records: [
    { id: 'r', parent: null, viewId: 'scatter', kind: 'interval', field: 'price', value: [0, 100], cause: { requestedBy: 'user' } },
    { id: 'a', parent: 'r', viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'agent' } },
  ],
  bookmarks: [],
  branches: [{ tip: 'a', length: 2, actor: 'user', active: true }],
  cursor: 'r',
  head: 'a',
};

/** A session view reduced to what the door touches: a state, a subscription and the five actions. */
function fakeView(initial: SessionViewState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const calls: unknown[][] = [];
  const act1 = (name: string) => vi.fn(async (...args: unknown[]) => (calls.push([name, ...args]), { ok: false, sentence: name }));
  const view = {
    getState: () => state,
    subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)),
    seek: act1('seek'),
    stepBack: act1('stepBack'),
    stepForward: act1('stepForward'),
    bookmark: act1('bookmark'),
    returnToNow: act1('returnToNow'),
  } as unknown as SessionView;
  return { view, calls, set: (next: SessionViewState) => ((state = next), listeners.forEach((l) => l())) };
}

function Bar({ view, seen }: { view: SessionView; seen: TimeTravel[] }): JSX.Element {
  const time = useTimeTravel(view);
  seen.push(time);
  return <TimeTravelBar {...time} />;
}

describe('useTimeTravel — the door over a session view', () => {
  it('hands the bar a model of the state and the view’s own actions', () => {
    const state = { ...mapPollState(RAW), viewingPast: true };
    const { view, calls } = fakeView(state);
    const seen: TimeTravel[] = [];
    const { container } = render(<Bar view={view} seen={seen} />);

    expect(seen[0]!.model).toEqual(timeTravelModel({ commits: state.commits, cursor: 'r', head: 'a', bookmarks: [], pathCount: 1 }));
    expect(seen[0]!.viewingPast).toBe(true);
    expect(container.querySelectorAll('.vzf-rail-tick')).toHaveLength(2);

    fireEvent.keyDown(container.querySelector('[role="slider"]')!, { key: 'ArrowRight' });
    fireEvent.click(container.querySelector('[data-step="forward"]')!);
    fireEvent.click(container.querySelector('[data-vzf="return-now"]')!);
    void seen[0]!.onStepBack();
    void seen[0]!.onNameBookmark('here');
    expect(calls).toEqual([['seek', 'a'], ['stepForward'], ['returnToNow'], ['stepBack'], ['bookmark', 'here']]);
  });

  it('retains a future table reason through the poll, hook and rendered bar beside a judged count', () => {
    const wire = {
      ...RAW, viewingPast: true,
      views: [{ viewId: 'orders', actor: 'user', rowCount: 7 }],
      notJudged: [
        { table: 'sales', reason: 'data-replaced' },
        { table: 'visits', reason: 'internal-future-code' },
      ],
    };
    const state = mapPollState(wire);
    const { container } = render(<Bar view={fakeView(state).view} seen={[]} />);
    const banner = container.querySelector('[data-vzf="past-mark"]')!.getAttribute('title')!;
    expect(banner).toContain('"visits"');
    expect(banner).toContain('"sales"');
    expect(banner).toContain('Rows in "visits" are not judged here: reason not stated.');
    expect(banner).not.toContain('internal-future-code');
    expect(banner).not.toContain('"orders"');
    expect(state.views.find(v => v.viewId === 'orders')?.rowCount).toBe(7);
  });

  it('shows an unknown-only reply in the accessible past chip with no legacy field', () => {
    const state = mapPollState({ ...RAW, viewingPast: true, notJudged: [{ table: 'stock', reason: 'private-future-code' }] });
    expect(state).not.toHaveProperty('notJudged');
    function CompactBar(): JSX.Element {
      return <TimeTravelBar {...useTimeTravel(view)} />;
    }
    const view = fakeView(state).view;
    const { container } = render(<CompactBar />);
    const mark = container.querySelector('[data-vzf="past-mark"]')!;
    expect(mark.getAttribute('title')).toContain('Rows in "stock" are not judged here: reason not stated.');
    expect(mark.querySelector('.vzf-sr-only')?.textContent).toBe(mark.getAttribute('title'));
    expect(container.innerHTML).not.toContain('private-future-code');
  });

  it('carries the tables whose data moved since a past point, and the bar says so; none listed, the key is absent', () => {
    const listed = mapPollState({ ...RAW, viewingPast: true, notJudged: [{ table: 'sales', reason: 'data-replaced' }] });
    expect(listed).not.toHaveProperty('notJudgedReports');
    const seen: TimeTravel[] = [];
    const { container } = render(<Bar view={fakeView(listed).view} seen={seen} />);
    expect(seen[0]!.notJudged).toEqual(listed.notJudged);
    expect(container.querySelector('[data-vzf="past-mark"]')?.getAttribute('title')).toContain('Rows in "sales" are not judged here: the data was replaced since this point');
    cleanup();
    const none: TimeTravel[] = [];
    render(<Bar view={fakeView({ ...mapPollState(RAW), viewingPast: true }).view} seen={none} />);
    expect('notJudged' in none[0]!).toBe(false);
  });

  it('each move hands back what the session said about it', async () => {
    const { view } = fakeView(mapPollState(RAW));
    const seen: TimeTravel[] = [];
    render(<Bar view={view} seen={seen} />);
    const door = seen[0]!;
    expect(await Promise.all([door.onSeek('a'), door.onStepBack(), door.onStepForward(), door.onReturnToNow()])).toEqual(['seek', 'stepBack', 'stepForward', 'returnToNow'].map((sentence) => ({ ok: false, sentence })));
  });

  it('follows the view: a new state is a new model, the same state is the same model, the actions never change', () => {
    const first = mapPollState(RAW);
    const { view, set } = fakeView(first);
    const seen: TimeTravel[] = [];
    const { rerender } = render(<Bar view={view} seen={seen} />);
    rerender(<Bar view={view} seen={seen} />);
    expect(seen[1]!.model).toBe(seen[0]!.model);

    act(() => set(mapPollState({ ...RAW, cursor: 'a' })));
    const last = seen[seen.length - 1]!;
    expect(last.model.cursor).toBe('a');
    expect(last.model).not.toBe(seen[0]!.model);
    expect(last.onSeek).toBe(seen[0]!.onSeek);
    expect(screen.queryByText(/Return to now/)).toBeNull();
  });
});

describe('TimeTravelBar — renders the model it is given', () => {
  const commits = mapPollState(RAW).commits;

  it('an empty log says there are no commits yet', () => {
    const { container } = render(<TimeTravelBar model={timeTravelModel({ commits: [], cursor: null, head: null })} />);
    expect(container.querySelector('.vzf-rail-empty')!.textContent).toContain('no commits yet');
  });

  it('a log with steps and no lineage to draw does not claim it is empty', () => {
    const { container } = render(<TimeTravelBar model={timeTravelModel({ commits, cursor: null, head: null })} />);
    expect(container.querySelector('.vzf-rail-empty')!.textContent).toBe('none of the 2 recorded steps is on a path that can be drawn here');
  });

  it('a cursor that is not in the log leaves no bar marked and says so beside the rail', () => {
    const { container } = render(<TimeTravelBar model={timeTravelModel({ commits, cursor: 'gone', head: 'a' })} />);
    expect(container.querySelectorAll('.vzf-rail-tick')).toHaveLength(2);
    expect(container.querySelector('[data-cursor]')).toBeNull();
    expect(container.querySelector('[role="slider"]')!.getAttribute('aria-valuenow')).toBe('0');
    expect(container.querySelector('[role="slider"]')!.getAttribute('aria-valuetext')).toBe('No step in view: the cursor is not among the recorded steps');
    expect(container.querySelector('[data-vzf="rail-scope"]')!.textContent).toBe('2 of 2 steps · this path · the cursor is not among the recorded steps');
  });

  it('a flag stands on the moment its bookmark NAMES, not on the act of naming it', () => {
    const bookmarks = [{ label: 'named', commitId: 'a', at: 'r', ts: 1, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' }];
    const { container } = render(<TimeTravelBar model={timeTravelModel({ commits, cursor: 'a', head: 'a', bookmarks })} />);
    expect(container.querySelector('[data-bookmark-flag="r"]')).not.toBeNull();
    expect(container.querySelector('[data-bookmark-flag="a"]')).toBeNull();
    expect(container.querySelector('[data-commit="r"]')!.getAttribute('title')).toContain('⚑ named');
  });

  it('a step with no intent says no intent in its title', () => {
    const plain = commits.map((c) => ({ ...c, intent: '' }));
    const { container } = render(<TimeTravelBar model={timeTravelModel({ commits: plain, cursor: 'a', head: 'a' })} />);
    expect(container.querySelector('[data-commit="a"]')!.getAttribute('title')).toBe(`Step 2 · by an agent · #a ${plain[1]!.label} · now`);
  });

  it('draws only what the model says: a hand-made model is rendered as given', () => {
    const model = timeTravelModel({ commits, cursor: 'r', head: 'a' });
    const edited = { ...model, explore: { ...model.explore, back: 'elsewhere', bars: model.explore.bars.slice(0, 1) } };
    const { container } = render(<TimeTravelBar model={edited} />);
    expect(container.querySelectorAll('.vzf-rail-tick')).toHaveLength(1);
    expect((container.querySelector('[data-step="back"]') as HTMLButtonElement).disabled).toBe(false);
  });
});
