import { expect, it } from 'vitest';
import { timeTravelModel } from './index.js';
import { skip, state } from './fork.test.helper.js';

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
  expect(rail(null).explore).toMatchObject({ back: null, forward: null, behind: null });
  expect(rail('gone').explore.coverage.cursorMissing).toBe(true);
  // a hidden step has no place to count from, unless it is now itself: then nothing is behind it
  expect(rail('inner').explore.behind).toBeNull();
  expect(timeTravelModel({ ...state, cursor: 'last', skip: (c) => c.id === 'last' }).explore).toMatchObject({ at: null, cursorGap: 2, behind: 0 });
  expect(timeTravelModel({ ...state, cursor: 'gone', head: 'gone', skip }).explore.behind).toBeNull();
});
