import { describe, expect, it, vi } from 'vitest';
import {
  addResult, createConversationDashboard, dismissPanel, movePanel, readPanel,
  type ConversationRef, type ConversationResult, type ConversationState,
} from './index.js';

const first: ConversationResult = {
  conversation: 'chat-a', resultId: 'queue-A', revision: 0,
  intent: 'compare', title: 'Private desk counts', subject: 'Morning check-ins', scope: 'North branch',
  window: '2026-03-01 UTC', unit: 'visits', statistic: 'sum', grain: 'aggregate',
  fields: ['desk', 'visits'], rows: [{ desk: 'Booking', visits: 14 }, { desk: 'Billing', visits: 17 }],
};
const second = { ...first, resultId: 'queue-B' };
const newer = { ...first, title: 'Updated', revision: 2, rows: [{ desk: 'Booking', visits: 12 }] };
const otherWindow = { ...first, revision: 3, window: '2026-03-02 UTC' };
const start = createConversationDashboard(first.conversation);
const one = addResult(start, first);
const both = addResult(one, second);
const pin = one.panels[0]!;
const reopen = (value: ConversationState): ConversationState => JSON.parse(JSON.stringify(value));

describe('Conversation-scoped preview', () => {
  it('stores the exact addresses and content names, keeping measurements out of persistent state', () => {
    expect(start.panels).toEqual([]);
    expect(one).toEqual({
      format: 2,
      conversation: 'chat-a',
      panels: [{
        conversation: 'chat-a', resultId: 'queue-A', revision: 0,
        id: expect.stringMatching(/^panel:local-[a-f0-9]{16}-[a-f0-9]{64}$/),
        snapshot: expect.stringMatching(/^snapshot:local-[a-f0-9]{16}-[a-f0-9]{64}$/),
      }],
      latest: [{ conversation: 'chat-a', resultId: 'queue-A', revision: 0, id: pin.id, snapshot: pin.snapshot }], dismissed: [],
    });
    expect(Object.isFrozen(pin)).toBe(true);
    expect(reopen(one)).toEqual(one);
    expect(addResult(start, { ...first, revision: -1 })).toBe(start);
    expect(() => createConversationDashboard('  ')).toThrow(/nonempty/);
  });

  it('admits independent streams with the same revision but never crosses conversations', () => {
    const other = createConversationDashboard('chat-b');
    const foreign = { ...first, conversation: 'chat-b' };
    expect(addResult(other, first)).toBe(other);
    expect(addResult(one, foreign)).toBe(one);
    expect(addResult(other, foreign).panels[0]!.id).not.toEqual(pin.id);
    expect(both.panels.map(p => p.resultId)).toEqual(['queue-A', 'queue-B']);
    expect(both.panels[0]!.id).not.toEqual(both.panels[1]!.id);
    expect(addResult(one, { ...first, resultId: '__proto__' }).panels).toHaveLength(2);
  });

  it('preserves order and identity across refresh, repeated delivery and reopening', () => {
    const saved = movePanel(both, pin.id, 1);
    const replay = addResult(reopen(saved), newer);
    expect(saved.panels.map(panel => panel.revision)).toEqual([0, 0]);
    expect(replay.panels).toEqual([both.panels[1], { ...pin, revision: 2, snapshot: expect.any(String) }]);
    expect(replay.panels[1]!.snapshot).not.toBe(pin.snapshot);
    expect(addResult(replay, newer)).toBe(replay);
    expect(addResult(replay, { ...newer, title: 'A rewrite' })).toBe(replay);
    expect(addResult(replay, { ...otherWindow, revision: 1 })).toBe(replay);
    expect(movePanel(replay, pin.id, 0)).toEqual(addResult(both, newer));
    expect(addResult(replay, { ...newer, revision: 5, rows: [] }).latest[0]).toMatchObject({ revision: 5, id: null });
  });

  it('rejects a stale or foreign address before inspecting the result body', () => {
    const seen = vi.fn();
    for (const result of [first, { ...newer, conversation: 'chat-b' }]) {
      const watched = new Proxy(result, {
        getOwnPropertyDescriptor(input, key) {
          if (key === 'rows') seen();
          return Reflect.getOwnPropertyDescriptor(input, key);
        },
      });
      expect(addResult(one, watched)).toBe(one);
      expect(readPanel(pin, () => ({ ...result, resultId: 'other' }))).toBeUndefined();
    }
    expect(seen).not.toHaveBeenCalled();
  });

  it.each([0, 1.2, NaN, Infinity, -1, 2])('ignores invalid or unchanged destination %s', index => {
    expect(movePanel(both, pin.id, index)).toBe(both);
    expect(movePanel(both, 'absent', index)).toBe(both);
  });

  it('dismisses a panel across replay and refresh without dismissing another window', () => {
    const saved = dismissPanel(both, pin.id);
    expect(dismissPanel(saved, pin.id)).toBe(saved);
    expect(addResult(saved, first)).toBe(saved);
    const advanced = addResult(reopen(saved), newer);
    expect(advanced.panels).toEqual([both.panels[1]]);
    expect(addResult(advanced, newer)).toBe(advanced);
    expect(addResult(advanced, { ...otherWindow, revision: 1 })).toBe(advanced);
    const compared = addResult(advanced, otherWindow);
    expect(compared.panels).toHaveLength(2);
    expect(compared.panels[1]!.id).not.toBe(pin.id);
    expect(addResult(compared, { ...newer, revision: 4 }).panels).toEqual(compared.panels);
  });

  it.each([
    { subject: 'Returns' }, { scope: 'South branch' }, { unit: 'people' }, { statistic: 'max' },
    { grain: 'observation' }, { window: '2026-04-01 UTC' },
    { fields: ['site', 'visits'], rows: [{ site: 'West', visits: 16 }] },
  ] as Partial<ConversationResult>[])('appends a distinct comparison for %j', change => {
    const compared = addResult(one, { ...newer, ...change });
    expect(compared.panels).toHaveLength(2);
    expect(compared.panels[0]).toBe(pin);
    expect(compared.panels[1]!.id).not.toBe(pin.id);
    const refreshed = addResult(compared, { ...newer, revision: 3 });
    expect(refreshed.panels[0]!.id).toBe(pin.id);
    expect(refreshed.panels[1]).toBe(compared.panels[1]);
  });
});

describe('Read an authorized view or an exact saved pin', () => {
  it('looks up only the immutable address, authorizes again and expires just one chart on replay', () => {
    const saved = reopen(addResult(both, newer));
    let authorized = true;
    const resolve = vi.fn((ref: ConversationRef) => {
      expect(Object.isFrozen(ref)).toBe(true);
      if (ref.resultId === second.resultId) return second;
      return authorized ? newer : undefined;
    });
    expect(readPanel(saved.panels[0]!, resolve)).toMatchObject(newer);
    authorized = false;
    expect(saved.panels.map(p => readPanel(p, resolve)?.title)).toEqual([undefined, second.title]);
    expect(resolve.mock.calls).toEqual([
      [{ conversation: 'chat-a', resultId: 'queue-A', revision: 2 }],
      [{ conversation: 'chat-a', resultId: 'queue-A', revision: 2 }],
      [{ conversation: 'chat-a', resultId: 'queue-B', revision: 0 }],
    ]);
    expect(readPanel(pin, () => newer)).toBeUndefined();
    expect(readPanel(pin, () => first)).toMatchObject(first);
    expect(readPanel(saved.panels[0]!, () => first)).toBeUndefined();
  });

  it.each([
    { resultId: 'wrong' }, { conversation: 'chat-b' }, { revision: 7 }, { grain: 'observation' },
    { title: 'Changed' }, { subject: 'Changed' }, { scope: 'Changed' }, { unit: 'Changed' },
    { window: 'Now' }, { statistic: 'mean' }, { fields: [] }, { rows: [...first.rows].reverse() },
    { rows: newer.rows }, { rows: [] },
  ] as Partial<ConversationResult>[])('withholds mismatched evidence %j', change => {
    expect(readPanel(pin, () => ({ ...first, ...change }))).toBeUndefined();
  });

  it('withholds results for a tampered pin, an expired figure or a throwing resolver', () => {
    expect(readPanel({ ...pin, id: 'changed' }, () => first)).toBeUndefined();
    expect(readPanel({ ...pin, snapshot: 'changed' }, () => first)).toBeUndefined();
    expect(readPanel(pin, () => undefined)).toBeUndefined();
    expect(readPanel(pin, () => { throw Error('sensitive error'); })).toBeUndefined();
    expect(readPanel(pin, () => ({ ...first, conversation: 'chat-b' }))).toBeUndefined();
    expect(readPanel({ ...pin, revision: -1 }, () => first)).toBeUndefined();
  });

  it('projects only bound fields, never calls getters and detaches the rendering from the host', () => {
    const hidden = vi.fn(() => 'private');
    const row = Object.defineProperty({ visits: 17, desk: 'Billing' }, 'extra', { enumerable: true, get: hidden });
    const input = { ...first, rows: [{ visits: 14, desk: 'Booking', details: 'omit' }, row], private: 'omit' };
    const view = readPanel(pin, () => input)!;
    expect(view.rows).toEqual(first.rows);
    expect(view).not.toHaveProperty('private');
    expect(hidden).not.toHaveBeenCalled();
    expect(Object.isFrozen(view.rows[1])).toBe(true);
    expect(Object.isFrozen(row)).toBe(false);
    row.visits = 20;
    expect(view.rows[1]!.visits).toBe(17);
    expect(readPanel(pin, () => input)).toBeUndefined();
  });
});
