import { expect, it } from 'vitest';
import { timeTravelModel } from './index.js';
import { skip, state, written, writing } from './fork.test.helper.js';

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

it('tells words left off the rail with the step they were written at: standing there is that step, and going there keeps them', () => {
  const at = (cursor: string, hide = writing) => timeTravelModel({ ...written, cursor, skip: hide }).explore;
  // pick, then a note and a bookmark about it; split, then a note, which is the newest commit
  expect(at('split-note')).toMatchObject({
    at: 2, behind: 0, back: 'pick-flag', forward: null, stop: 'split', coverage: { shown: 2, hidden: 3 },
    bars: [
      { id: 'pick', target: 'pick-flag', cursor: false, head: false, ahead: false, bookmarkNames: ['Picked', 'Written'] },
      { id: 'split', target: 'split-note', cursor: true, head: true, ahead: false, bookmarked: false },
    ],
  });
  expect(at('split-note').cursorGap).toBeUndefined();
  for (const there of ['pick', 'pick-note', 'pick-flag']) expect(at(there)).toMatchObject({ at: 1, behind: 1, back: null, forward: 'split-note', stop: 'pick' });
  expect(timeTravelModel({ ...written, cursor: 'split-note', skip: writing }).cursorLabel).toBe('x = region');
  // with nothing left off, a step is gone to by its own id, and no bar names another place
  expect(timeTravelModel(written).explore.bars.map((bar) => 'target' in bar)).toEqual([false, false, false, false, false]);
  expect(timeTravelModel(written).explore).not.toHaveProperty('wordsAhead');
});

it('says when the cursor is on a step and before words written at it: those words are the next place to go, and it is not now', () => {
  const at = (cursor: string) => timeTravelModel({ ...written, cursor, skip: writing }).explore;
  expect(['pick', 'pick-note', 'pick-flag', 'split', 'split-note'].map((id) => at(id).wordsAhead)).toEqual([true, true, undefined, true, undefined]);
  // on the newest step, before its note: the step is in view, now is after the note, and no step is between them
  expect(at('split')).toMatchObject({ at: 2, behind: null, back: 'pick-flag', forward: 'split-note', stop: 'split' });
  expect(at('split-note')).toMatchObject({ at: 2, behind: 0, forward: null });
});

it('words after a step that changed something and is left off too have no bar to stand on, nor have words before the first one', () => {
  const at = (cursor: string, hidden: readonly string[]) => timeTravelModel({ ...written, cursor, skip: (c) => writing(c) || hidden.includes(c.id) }).explore;
  expect(at('split-note', ['split'])).toMatchObject({ at: null, cursorGap: 1, behind: 0, back: 'pick-flag', forward: null, bars: [{ id: 'pick', target: 'pick-flag' }] });
  expect(at('pick-note', ['pick'])).toMatchObject({ at: null, cursorGap: 0, behind: null, back: null, forward: 'split-note' });
});
