/** A host whose `identify` gives one name to two results. No delivery may cost another result its panel, or the document. */
import { describe, expect, it } from 'vitest';
import {
  addResult, createConversationDashboard, dismissPanel, inspectPanel, movePanel, prepareConversationResult,
  restoreConversationDashboard, type ConversationIdentity, type ConversationResult, type ConversationState,
} from './index.js';

const loans: ConversationResult = {
  conversation: 'library', resultId: 'loans', revision: 1, title: 'Loans by desk', scope: 'Main branch', subject: 'Loans',
  window: 'Monday', statistic: 'Sum', unit: 'books', intent: 'compare', grain: 'aggregate',
  fields: ['desk', 'books'], rows: [{ desk: 'North', books: 4 }, { desk: 'South', books: 8 }],
};
const visits = { ...loans, resultId: 'visits', subject: 'Visits', unit: 'people' };
const empty = createConversationDashboard('library');
const reopen = (state: ConversationState) => restoreConversationDashboard('library', JSON.stringify(state));
/** The document after a page reload: the names this load made now carry the mark of an earlier one. */
let loads = 0;
function reloaded(state: ConversationState) {
  const mark = `eeeeeeee${String(++loads).padStart(8, '0')}`;
  return restoreConversationDashboard('library', JSON.stringify(state).replace(/local-(?!e{8})[0-9a-f]{16}/g, `local-${mark}`))!;
}

const oneName: ConversationIdentity = domain => `${domain}-name-for-all`;
const careless = (result: ConversationResult) => prepareConversationResult(result, oneName);

describe('two results under one panel name', () => {
  const first = addResult(empty, careless(loans));
  const second = addResult(first, careless(visits));

  it('keeps the first panel and shows the second stream as unavailable', () => {
    expect(second.panels).toEqual(first.panels);
    expect(second.latest).toEqual([first.latest[0], { conversation: 'library', resultId: 'visits', revision: 1, id: null, snapshot: null }]);
    expect(inspectPanel(second, second.panels[0]!, () => careless(loans)).status).toBe('current');
    expect(reopen(second)).toEqual(second);
  });

  it('shows the second stream once it has a name of its own', () => {
    const fixed = addResult(second, { ...visits, revision: 2 });
    expect(fixed.panels.map(panel => panel.resultId)).toEqual(['loans', 'visits']);
    expect(reopen(fixed)).toEqual(fixed);
  });

  it('keeps the name with its owner when that panel is dismissed or an older revision', () => {
    const dismissed = dismissPanel(first, first.panels[0]!.id);
    const failed = addResult(first, { ...loans, revision: 2, rows: [] });
    for (const state of [dismissed, failed]) {
      const next = addResult(state, careless(visits));
      expect(next.panels).toEqual(state.panels);
      expect(next.latest[1]).toMatchObject({ resultId: 'visits', id: null });
      expect(reopen(next)).toEqual(next);
    }
  });

  it('says so too when the owner was dismissed and has moved on, and keeps the owner dismissed', () => {
    const dismissed = dismissPanel(first, first.panels[0]!.id);
    for (const movedOn of [{ ...loans, revision: 2, rows: [] }, { ...loans, revision: 2 }]) {
      const state = addResult(dismissed, movedOn);
      const next = addResult(state, careless(visits));
      expect(next.latest.find(head => head.resultId === 'visits')).toMatchObject({ id: null, snapshot: null });
      expect(next.panels).toEqual(state.panels);
      const back = addResult(next, careless({ ...loans, revision: 3 }));
      expect(back.latest[0]).toMatchObject({ resultId: 'loans', id: first.panels[0]!.id });
      expect(back.panels.some(panel => panel.id === first.panels[0]!.id)).toBe(false);
      expect(reopen(back)).toEqual(back);
    }
  });

  it('does not rename a saved panel to the name of another result', () => {
    const state = reloaded(addResult(first, visits));
    expect(addResult(state, careless(visits))).toBe(state);
  });
});

/** A small seeded generator, so a failure repeats. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

it('opens after every step of a random conversation, and a delivery touches only its own panels', () => {
  let shared = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const pick = random(seed);
    const names = ['first-shared-name', 'second-shared-name', 'third-shared-name'];
    const identify: ConversationIdentity = domain => domain === 'panel' ? names[pick(3)]! : `snapshot-${pick(1e6)}-of-a-result`;
    let state = empty;
    for (let step = 0; step < 14; step++) {
      const before = state;
      const act = pick(10);
      const panel = state.panels[pick(Math.max(1, state.panels.length))];
      if (act === 0 && panel) state = dismissPanel(state, panel.id);
      else if (act === 1 && panel) state = movePanel(state, panel.id, pick(state.panels.length));
      else if (act === 2) state = reloaded(state);
      else {
        const resultId = ['loans', 'visits', 'returns'][pick(3)]!;
        const head = state.latest.find(item => item.resultId === resultId);
        const result = {
          ...loans, resultId, window: ['Monday', 'Tuesday'][pick(2)]!, revision: (head?.revision ?? 0) + pick(3),
          ...(pick(6) === 0 && { rows: [] }),
        };
        const named = pick(4) === 0 || !result.rows.length ? result : prepareConversationResult(result, identify);
        state = addResult(state, named);
        const others = (from: ConversationState) => from.panels.filter(item => item.resultId !== resultId);
        expect(others(state), `seed ${seed}, step ${step}`).toEqual(others(before));
        const owner = before.panels.find(item => item.id === state.latest.find(h => h.resultId === resultId)?.id);
        if (named !== result && !owner && state.latest.find(h => h.resultId === resultId)?.id === null) shared++;
      }
      expect(reopen(state), `seed ${seed}, step ${step}`).toEqual(state);
    }
  }
  expect(shared).toBeGreaterThan(50);
});
