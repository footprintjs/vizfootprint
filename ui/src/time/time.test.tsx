// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { mapPollState, type RawPollState } from '../adapter/sessionView.js';
import { timeTravelOf } from '../history/model.js';
import { railScope } from './rail.js';
import { BranchMap } from './BranchMap.js';

afterEach(cleanup);

// r → a → b (head); a → c (sibling leaf).  bookmarks at r ("start") and b ("mid").
const RAW: RawPollState = {
  records: [
    { id: 'r', parent: null, viewId: 'scatter', kind: 'interval', field: 'price', value: [0, 100], cause: { requestedBy: 'user' } },
    { id: 'a', parent: 'r', viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'agent' } },
    { id: 'b', parent: 'a', viewId: 'scatter', kind: 'interval', field: 'price', value: [40, 60], cause: { requestedBy: 'user' } },
    { id: 'c', parent: 'a', viewId: 'scatter', kind: 'interval', field: 'price', value: [70, 90], cause: { requestedBy: 'agent' } },
  ],
  bookmarks: [
    { label: 'start', commitId: 'r', ts: 10, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' },
    { label: 'mid', commitId: 'b', ts: 20, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' },
  ],
  branches: [{ tip: 'b', length: 3, actor: 'user', active: true }, { tip: 'c', length: 3, actor: 'agent', active: false }],
  cursor: 'b',
  head: 'b',
};
const S = mapPollState(RAW);

it('explains when the cursor is elsewhere or missing from the recorded path', () => {
  const other = timeTravelOf({ ...S, cursor: 'c' });
  expect(railScope(other.explore.coverage)).toBe('3 of 4 steps · this path of 2 · now is on another path');
  const missing = timeTravelOf({ ...S, cursor: 'gone' });
  expect(railScope(missing.explore.coverage)).toBe('3 of 4 steps · this path of 2 · the cursor is not among the recorded steps');
  const one = timeTravelOf({ ...S, commits: S.commits.slice(0, 1), branches: [], head: 'r', cursor: 'gone' });
  expect(railScope(one.explore.coverage)).toBe('1 of 1 steps · this path · the cursor is not among the recorded steps');
});

describe('BranchMap', () => {
  it('renders a node per commit, rings the cursor + head, and seeks on click', () => {
    const onSeek = vi.fn();
    const { container } = render(<BranchMap commits={S.commits} cursor="a" head="b" bookmarks={S.bookmarks} onSeek={onSeek} />);
    expect(container.querySelectorAll('.vzf-bm-node')).toHaveLength(4);
    expect(container.querySelector('.vzf-bm-dot.vzf-cursor')).not.toBeNull();
    expect(container.querySelector('.vzf-bm-dot.vzf-head')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-commit="c"]')!);
    expect(onSeek).toHaveBeenCalledWith('c');
  });

  it('shows an empty note when there are no commits', () => {
    const { container } = render(<BranchMap commits={[]} cursor={null} head={null} />);
    expect(container.querySelector('.vzf-bm-empty')).not.toBeNull();
  });
});
