// @vitest-environment node
/**
 * "CLEAR ALL" IS ONE GESTURE, AND A READER SAYS IT AS ONE ACT.
 *
 * | case                               | what holds                                                                  |
 * |------------------------------------|-----------------------------------------------------------------------------|
 * | three live selections, clear all   | three clear commits, as before, each with the same `correlationId`          |
 * | the history reader                 | delivers the three, each with that `correlationId`                          |
 * | the sentence owner                 | "user: cleared 3 selections" — one sentence for the three                   |
 * | two live selections, clear all     | two clears with one `correlationId`: "user: cleared 2 selections"           |
 * | one live selection, clear all      | one clear, stored exactly as a single clear (no `correlationId`)            |
 * | two clear-alls                     | two different ids: two gestures, never one                                  |
 * | a host with no `crypto.randomUUID` | still one id per gesture, with a random part                                |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { groupedSentences, openHistoryReader, openOrderedHistory } from 'vizfootprint/session';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { createSessionView, sessionSource } from './sessionView.js';

afterEach(() => vi.unstubAllGlobals());

const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const identity = { stream: 'clear-all', generation: 'one', dataRevision: 'rows' };

/** Rows for a reader's store, kept in memory. */
function memoryStore() {
  const rows = new Map<string, unknown>(), receipts = new Map<string, unknown>();
  return { transaction: <T,>(key: string, run: (tx: never) => T): T => run({
    read: () => rows.get(key), write: (state: unknown) => rows.set(key, state),
    accepted: (id: string) => receipts.get(key + id), rememberAcceptance: (id: string, receipt: unknown) => receipts.set(key + id, receipt),
  } as never) };
}

async function selectThree(session: ReturnType<ReturnType<typeof buildDashboard>['createSession']>) {
  for (const action of [
    { verb: 'select', viewId: 'bar', field: 'category', value: 'Work' },
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90] },
    { verb: 'select', viewId: 'bar2', field: 'category', values: ['Party', 'Formal'] },
  ] as const) {
    expect((await session.dispatch({ ...action, cause } as never, { as: 'user' })).ok).toBe(true);
  }
}

describe('clear all', () => {
  it('lands one clear per selection, all marked as one gesture, and a reader says them as one act', async () => {
    const base = makeDashboardDef();
    const history = openOrderedHistory(buildDashboard({ ...base, actors: { ...base.actors, bar2: { actor: 'user', label: 'Category again' } } }).createSession(), identity);
    const { session } = history;
    await selectThree(session);
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    expect(view.getState().selections).toHaveLength(3);

    expect((await view.clearAll()).ok).toBe(true);
    const clears = session.commits('anywhere').slice(3);
    expect(clears).toHaveLength(3);
    const gesture = clears[0]!.correlationId;
    expect(gesture).toMatch(/^gesture:/);
    expect(clears.every((c) => c.correlationId === gesture)).toBe(true);

    const grant = { session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore() as never, () => grant);
    expect(reader.qualify()).toBe('ready');
    const acts = JSON.parse(reader.page(reader.issue()!)).acts as Record<string, unknown>[];
    expect(acts.slice(3).map((act) => [act['kind'], act['correlationId']])).toEqual([['clear', gesture], ['clear', gesture], ['clear', gesture]]);
    expect(acts.slice(0, 3).every((act) => !('correlationId' in act))).toBe(true);
    expect(groupedSentences(acts as never)).toEqual([
      'user: category = Work',
      'user: price = 60 – 90',
      // an ordinary reader names a match's value as omitted (a native-match receiver carries it)
      'user: category (its value is not shown: a kind of value this reader does not carry)',
      'user: cleared 3 selections',
    ]);
    view.dispose();
  });

  it('two selections are two steps with one id, said together', async () => {
    const history = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity);
    const { session } = history;
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }, { as: 'user' });
    await session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause }, { as: 'user' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    expect(view.getState().selections).toHaveLength(2);
    expect((await view.clearAll()).ok).toBe(true);
    const clears = session.commits('anywhere').slice(2);
    expect(clears).toHaveLength(2);
    expect(clears[0]!.correlationId).toMatch(/^gesture:/);
    expect(clears[1]!.correlationId).toBe(clears[0]!.correlationId);
    const grant = { session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore() as never, () => grant);
    expect(reader.qualify()).toBe('ready');
    const acts = JSON.parse(reader.page(reader.issue()!)).acts;
    expect(groupedSentences(acts)).toEqual(['user: category = Work', 'user: price = 60 – 90', 'user: cleared 2 selections']);
    view.dispose();
  });

  it('a single selection is one step, stored as a single clear is', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }, { as: 'user' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.clearAll();
    const [, clear] = session.commits('anywhere');
    expect(clear).toBeDefined();
    expect(clear).not.toHaveProperty('correlationId');
    view.dispose();
  });

  it('two clear-alls are two gestures, with or without crypto.randomUUID on the host', async () => {
    for (const host of ['with', 'without']) {
      if (host === 'without') vi.stubGlobal('crypto', {});
      const base = makeDashboardDef();
      const session = buildDashboard({ ...base, actors: { ...base.actors, bar2: { actor: 'user', label: 'Category again' } } }).createSession();
      const view = createSessionView(sessionSource(session), { as: 'user' });
      const ids: unknown[] = [];
      for (let round = 0; round < 2; round++) {
        await selectThree(session);
        await view.refresh();
        await view.clearAll();
        ids.push(session.commits('anywhere').at(-1)!.correlationId);
      }
      // with no randomUUID: the time, a count on this page and a random part
      const shape = host === 'with' ? /^gesture:[0-9a-f-]{36}$/ : /^gesture:\d+-\d+-[0-9a-z]+$/;
      expect(ids[0]).toMatch(shape);
      expect(ids[1]).toMatch(shape);
      expect(ids[0]).not.toBe(ids[1]);
      view.dispose();
      vi.unstubAllGlobals();
    }
  });
});
