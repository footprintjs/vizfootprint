import { expect, it, vi } from 'vitest';
import {
  addResult, createConversationDashboard, dismissPanel, movePanel, readPanel, restoreConversationDashboard,
  type ConversationPanel, type ConversationResult,
} from './index.js';

const result: ConversationResult = {
  conversation: 'A', resultId: 'stream', revision: 3,
  intent: 'compare', title: 'Wait by desk', subject: 'Wait', scope: 'Check-in', window: 'Monday',
  unit: 'min', statistic: 'median', grain: 'aggregate', fields: ['desk', 'wait'],
  rows: [{ desk: 'A', wait: 7 }],
};
const empty = createConversationDashboard('A');
const state = addResult(empty, result);
const both = addResult(state, { ...result, revision: 6, window: 'Tuesday' });
const pin = state.panels[0]!;
const other = both.panels[1]!;
const latest = state.latest[0]!;
const dismissed = dismissPanel(both, other.id);

it('reopens a complete dashboard, including an empty dashboard or a dismissed latest revision', () => {
  for (const saved of [empty, state, both, dismissed, dismissPanel(dismissed, pin.id)]) {
    expect(restoreConversationDashboard('A', JSON.stringify(saved))).toEqual(saved);
    expect(restoreConversationDashboard('A', saved)).toBe(saved);
    expect(restoreConversationDashboard('B', JSON.stringify(saved))).toBeUndefined();
    expect(restoreConversationDashboard('B', saved)).toBeUndefined();
  }
  const restored = restoreConversationDashboard('A', JSON.stringify(dismissed))!;
  expect(readPanel(restored.panels[0]!, () => result)).toMatchObject(result);
  expect(addResult(restored, { ...result, revision: 5 })).toBe(restored);
});

it('detaches restored states and never freezes caller-owned data, even with direct reducer use', () => {
  const saved = JSON.parse(JSON.stringify(both));
  const restored = restoreConversationDashboard('A', saved)!;
  const moved = movePanel(saved, pin.id, 1);
  const removed = dismissPanel(saved, pin.id);
  const advanced = addResult(saved, { ...result, revision: 8 });
  expect(Object.isFrozen(restored.panels[0])).toBe(true);
  saved.panels[1].revision = 81;
  saved.latest[0].revision = 82;
  saved.dismissed.push('bad');
  expect(restored).toEqual(both);
  expect(moved.panels[0]).toEqual(other);
  expect(removed.panels[0]).toEqual(other);
  expect(advanced.panels[1]).toEqual(other);
});

it('rejects invalid JSON, extra data, foreign members, duplicate IDs, and inconsistent revisions', () => {
  const invalid = [
    undefined, null, 'not JSON', '{"conversation": "A"}', { ...state, rows: [] },
    { ...state, panels: null }, { ...state, panels: Array(2) }, { ...state, panels: [pin, pin] },
    { ...state, panels: [{ ...pin, conversation: 'B' }] }, { ...state, panels: [{ ...pin, resultId: 'other' }] },
    { ...state, panels: [{ ...pin, id: 1 }] }, { ...state, panels: [{ ...pin, title: 'Private' }] },
    { ...state, panels: [{ ...pin, revision: -1 }] }, { ...state, panels: [{ ...pin, revision: 4 }] },
    { ...state, panels: [pin, { ...pin, id: other.id }] },
    { ...state, latest: [latest, latest] }, { ...state, latest: [{ ...latest, conversation: 'B' }] },
    { ...state, latest: [{ ...latest, revision: 4 }] }, { ...state, latest: [{ ...latest, title: 'bad' }] },
    { ...state, latest: [{ ...latest, revision: 1.2 }] }, { ...state, latest: [] },
    { ...empty, dismissed: [pin.id] }, { ...state, dismissed: [pin.id] }, { ...state, dismissed: ['bad'] },
    { ...dismissed, dismissed: [other.id, other.id] },
  ];
  for (const value of invalid) expect(restoreConversationDashboard('A', value)).toBeUndefined();
  expect(restoreConversationDashboard(undefined as never, state)).toBeUndefined();
  const foreign = { ...state, panels: [{ ...pin, conversation: 'B' }] };
  expect(dismissPanel(foreign, pin.id)).toBe(foreign);
  expect(movePanel(foreign, pin.id, 1)).toBe(foreign);
  expect(addResult(foreign, { ...result, revision: 10 })).toBe(foreign);
});

it('rejects malformed pins before lookup and syntactically valid substitutions after lookup', () => {
  const resolve = vi.fn(() => result);
  for (const change of [{ snapshot: null }, { snapshot: 'bad' }, { revision: -1 }, { id: 'bad' },
    { rows: [] }, { resultId: '' }, { conversation: null }]) {
    expect(readPanel({ ...pin, ...change } as ConversationPanel, resolve)).toBeUndefined();
  }
  expect(resolve).not.toHaveBeenCalled();
  expect(readPanel({ ...pin, id: other.id }, resolve)).toBeUndefined();
  expect(readPanel({ ...pin, snapshot: other.snapshot }, resolve)).toBeUndefined();
  expect(resolve).toHaveBeenCalledTimes(2);
});

it('requires one dismissal per missing stream head before accepting a replay', () => {
  const a = addResult(empty, { ...result, resultId: 'A', revision: 1 });
  const ab = addResult(a, { ...result, resultId: 'B', revision: 1 });
  const visible = dismissPanel(ab, ab.panels[1]!.id);
  const saved = JSON.parse(JSON.stringify(visible));
  expect(restoreConversationDashboard('A', saved)).toEqual(visible);
  saved.latest[0].revision = 20;
  expect(restoreConversationDashboard('A', saved)).toBeUndefined();
  expect(addResult(saved, { ...result, resultId: 'A', revision: 2 })).toBe(saved);
  const none = dismissPanel(visible, a.panels[0]!.id);
  expect(restoreConversationDashboard('A', JSON.stringify(none))).toEqual(none);
});
