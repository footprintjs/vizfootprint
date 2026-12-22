import { describe, expect, it, vi } from 'vitest';
import { addResult, createConversationDashboard, dismissPanel, inspectPanel, prepareConversationResult,
  readPanel, restoreConversationDashboard, type ConversationResult } from './index.js';

const result: ConversationResult = {
  conversation: 'desk', resultId: 'stream', revision: 1,
  title: 'Wait', scope: 'Station', subject: 'Queue', window: 'Monday',
  statistic: 'Maximum', unit: 'min', intent: 'compare', grain: 'aggregate',
  fields: ['desk', 'minutes'], rows: [{ desk: 'A', minutes: 10 }],
};
const empty = createConversationDashboard('desk');
const first = addResult(empty, result);
const pin = first.panels[0]!;
const copy = (state: typeof first) => restoreConversationDashboard('desk', JSON.stringify(state))!;

describe('Completed deliveries and saved findings', () => {
  it.each([{ rows: [] }, { rows: [{ desk: 'A', minutes: null }] }])('stops on an undrawable revision and recovers without dismissal', ({ rows }) => {
    const failed = copy(addResult(first, { ...result, revision: 3, rows }));
    const read = vi.fn(() => result);
    expect(failed.latest[0]).toMatchObject({ revision: 3, id: null });
    expect(inspectPanel(failed, pin, read)).toEqual({ status: 'newer-unavailable' });
    expect(read).not.toHaveBeenCalled();
    expect(addResult(failed, { ...result, revision: 2 })).toBe(failed);
    const valid = { ...result, revision: 4 };
    const state = copy(addResult(failed, valid));
    expect(state.panels.map(p => p.revision)).toEqual([4]);
    expect(inspectPanel(state, state.panels[0]!, () => valid).status).toBe('current');
    expect(inspectPanel(state, pin, read)).toMatchObject({ status: 'historical', view: result });
    expect(addResult(dismissPanel(failed, pin.id), valid).panels).toHaveLength(0);
  });

  it('does not swallow programmer errors or advance a stream through a foreign address', () => {
    const bad = new Proxy({ ...result, revision: 2 }, { getOwnPropertyDescriptor(o, k) {
      if (k === 'rows') throw TypeError('internal');
      return Reflect.getOwnPropertyDescriptor(o, k);
    } });
    expect(() => addResult(first, bad)).toThrow('internal');
    expect(addResult(first, { ...result, conversation: 'elsewhere', revision: 30, rows: [] })).toBe(first);
  });

  it('refuses malformed, unversioned and rolled-back pins, even with a dismissal', () => {
    const latest = addResult(first, { ...result, revision: 3 });
    const other = { ...result, resultId: 'other' };
    const fake = addResult(empty, other).panels[0]!;
    for (const bad of [
      { ...first, format: 1 },
      { ...first, panels: [{ ...pin, revision: 2 }], dismissed: [fake.id] },
      { ...latest, panels: [pin], dismissed: [fake.id] },
      { ...latest, panels: [{ ...pin, revision: 3, id: fake.id }] },
      { ...latest, latest: [...latest.latest, { ...latest.latest[0], resultId: 'other' }] },
    ]) expect(restoreConversationDashboard('desk', bad)).toBeUndefined();
    // The newest delivery had no chart, so no name can expose a panel from a revision nobody delivered.
    const failed = addResult(first, { ...result, revision: 3, rows: [] });
    const claims = (revision: number) => copy({ ...failed, panels: [{ ...pin, revision }] });
    expect(claims(2).panels[0]!.revision).toBe(2);
    expect(claims(4)).toBeUndefined();
    const resolve = vi.fn(() => result);
    for (const s of [null as never, empty, createConversationDashboard('other')]) {
      expect(inspectPanel(s, pin, resolve).status).toBe('invalid');
    }
    for (const p of [fake, { ...pin, revision: 5 }, { ...pin, id: fake.id }, { ...pin, conversation: 'b' }]) {
      expect(inspectPanel(first, p, resolve).status).toBe('invalid');
    }
    expect(resolve).not.toHaveBeenCalled();
  });

  it('keeps missing, expired, changed, malformed and failed outcomes distinct without returning diagnostics', () => {
    for (const reason of ['expired', 'denied'] as const) {
      expect(inspectPanel(first, pin, () => reason)).toEqual({ status: reason });
    }
    expect(inspectPanel(first, pin, () => undefined)).toEqual({ status: 'unavailable' });
    expect(inspectPanel(first, pin, () => ({ ...result, rows: [] }))).toEqual({ status: 'invalid' });
    expect(inspectPanel(first, pin, () => ({ ...result, title: 'Altered' }))).toEqual({ status: 'changed' });
    expect(inspectPanel(first, pin, () => {throw Error('private');})).toEqual({ status: 'failed' });
    expect(readPanel(pin, () => ({ ...result, prefer: 'bar' }))).toMatchObject({ title: result.title });
  });

  it('reuses only a detached prepared instance and rechecks permission on every read', () => {
    const input = { ...result, rows: [{ desk: 'A', minutes: 10 }] };
    const prepared = prepareConversationResult(input);
    const resolve = vi.fn(() => prepared);
    const a = readPanel(pin, resolve);
    input.rows[0]!.minutes = 20;
    expect(a).toMatchObject({ rows: result.rows });
    expect(Object.isFrozen(a!.rows[0])).toBe(true);
    expect(readPanel(pin, resolve)).toBe(a);
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(readPanel(pin, () => input)).toBeUndefined();
    expect(readPanel(pin, () => undefined)).toBeUndefined();
  });

  it('refuses two bodies claiming the same immutable head, including after dismissal', () => {
    const changed = { ...result, rows: [{ desk: 'A', minutes: 11 }] };
    const conflict = addResult(empty, changed).panels[0]!;
    const read = vi.fn(() => changed);
    expect(conflict.id).toBe(pin.id);
    const later = addResult(first, { ...result, window: 'Tuesday', revision: 2 });
    expect(inspectPanel(later, conflict, read)).toEqual({ status: 'changed' });
    const alternate = addResult(empty, { ...result, window: 'Friday' }).panels[0]!;
    expect(inspectPanel(later, { ...pin, id: alternate.id }, read)).toEqual({ status: 'changed' });
    expect(inspectPanel(later, pin, () => result).status).toBe('historical');
    expect(inspectPanel({ ...first, format: 1 } as never, pin, read).status).toBe('invalid');
    for (const state of [first, copy(dismissPanel(first, pin.id))]) {
      expect(inspectPanel(state, conflict, read)).toEqual({ status: 'changed' });
    }
    expect(read).not.toHaveBeenCalled();
    expect(restoreConversationDashboard('desk', { ...first, panels: [conflict] })).toBeUndefined();
    expect(restoreConversationDashboard('desk', { ...first, latest: [{ ...pin, id: null }] })).toBeUndefined();
  });

  it('stores only opaque references and lets the issuing host reopen them', () => {
    const tokens = new Map<string, string>();
    const issue = (_kind: string, digest: string) => {
      if (!tokens.has(digest)) tokens.set(digest, crypto.randomUUID());
      return tokens.get(digest)!;
    };
    const state = copy(addResult(empty, prepareConversationResult(result, issue)));
    const saved = state.panels[0]!;
    expect(saved.id).not.toEqual(pin.id);
    expect(JSON.stringify(state)).not.toContain('sha256');
    expect(readPanel(saved, () => prepareConversationResult(result, issue))).toMatchObject(result);
    expect(readPanel(saved, () => prepareConversationResult({ ...result, title: 'new' }, issue))).toBeUndefined();
    expect(() => prepareConversationResult(result, () => 'x')).toThrow(/opaque/);
    expect(() => prepareConversationResult(result, (_, digest) => digest.slice(-64))).toThrow(/opaque/);
  });
});
