// @vitest-environment node
/**
 * "CLEAR ALL" IS ONE ACT: ONE COMMIT, AND A READER SAYS IT IN ONE SENTENCE.
 *
 * | case                               | what holds                                                                  |
 * |------------------------------------|-----------------------------------------------------------------------------|
 * | three live selections, clear all   | one commit (`selections:clear`) whose `clears` names the three, no id minted |
 * | the history reader                 | delivers it as one act, with what it cleared                                |
 * | the sentence owner                 | "user: cleared 3 selections: category, price, category"                     |
 * | two live selections, clear all     | one commit: "user: cleared 2 selections: category, price"                   |
 * | one live selection, clear all      | one clear, stored exactly as a single clear (no `correlationId`)            |
 * | two clear-alls                     | two commits, two acts — never one; no host randomness is asked              |
 * | no reason given                    | none is recorded; the step and a path it starts are named by what it did    |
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
  it('lands one commit naming every selection, and a reader says it as one act', async () => {
    const base = makeDashboardDef();
    const history = openOrderedHistory(buildDashboard({ ...base, actors: { ...base.actors, bar2: { actor: 'user', label: 'Category again' } } }).createSession(), identity);
    const { session } = history;
    await selectThree(session);
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    expect(view.getState().selections).toHaveLength(3);

    expect((await view.clearAll()).ok).toBe(true);
    const clears = session.commits('anywhere').slice(3);
    expect(clears).toHaveLength(1);
    expect(clears[0]).toMatchObject({ viewId: 'selections:clear', value: null, cause: { requestedBy: 'user' } });
    expect(clears[0]!.cause).not.toHaveProperty('intent'); // nobody gave a reason, and none is made up
    expect(clears[0]!.clears!.map((c) => c.viewId)).toEqual(['bar', 'scatter', 'bar2']);
    expect(clears[0]).not.toHaveProperty('correlationId');
    expect(view.getState().selections).toEqual([]);

    const grant = { session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore() as never, () => grant);
    expect(reader.qualify()).toBe('ready');
    const acts = JSON.parse(reader.page(reader.issue()!)).acts as Record<string, unknown>[];
    expect(acts).toHaveLength(4);
    expect(acts[3]).toMatchObject({ kind: 'clear', viewId: 'selections:clear', clears: [{ viewId: 'bar', kind: 'point', field: 'category' }, { viewId: 'scatter', kind: 'interval', field: 'price' }, { viewId: 'bar2', kind: 'match', field: 'category' }] });
    expect(acts.every((act) => !('correlationId' in act))).toBe(true);
    expect(groupedSentences(acts as never)).toEqual([
      'user: category = Work',
      'user: price = 60 – 90',
      // an ordinary reader names a match's value as omitted (a native-match receiver carries it)
      'user: category (its value is not shown: a kind of value this reader does not carry)',
      'user: cleared 3 selections: category, price, category',
    ]);
    view.dispose();
  });

  it('a clear, a flip and a clear of everything say what they did, with no reason made up; so do the paths they start', async () => {
    const view = createSessionView(sessionSource(buildDashboard(makeDashboardDef()).createSession()), { as: 'user' });
    await view.refresh();
    await view.emit('bar', { rawValue: 'Formal', encoding: { kind: 'point', field: 'category' } });
    await view.emit('scatter', { rawValue: [60, 90], encoding: { kind: 'interval', field: 'price' } });
    const second = view.getState().commits[1]!.id;
    const made: unknown[] = [];
    // each act starts from the second step: the first goes on along the main path, every later one starts a path of its own
    for (const act of [() => view.clear('bar'), () => view.clear('bar'), () => view.setPolarity('bar', true), () => view.clearAll()]) {
      expect(await act()).toEqual({ ok: true });
      const { commits, paths } = view.getState();
      const { label, intent } = commits[commits.length - 1]!;
      made.push([paths.current, label, intent]);
      await view.seek(second);
    }
    expect(made).toEqual([
      ['main', 'category (cleared)', undefined],
      ['clear-category', 'category (cleared)', undefined],
      ['exclude-category', 'category not in {Formal}', undefined],
      ['clear-all', 'clear all', undefined],
    ]);
    view.dispose();
  });

  it('two selections are one commit, said in one sentence', async () => {
    const history = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity);
    const { session } = history;
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }, { as: 'user' });
    await session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause }, { as: 'user' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    expect(view.getState().selections).toHaveLength(2);
    expect((await view.clearAll()).ok).toBe(true);
    expect(session.commits('anywhere').slice(2)).toHaveLength(1);
    const grant = { session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore() as never, () => grant);
    expect(reader.qualify()).toBe('ready');
    const acts = JSON.parse(reader.page(reader.issue()!)).acts;
    expect(groupedSentences(acts)).toEqual(['user: category = Work', 'user: price = 60 – 90', 'user: cleared 2 selections: category, price']);
    view.dispose();
  });

  it('a single selection is one step, stored as a single clear is', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }, { as: 'user' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.clearAll();
    const [, clear] = session.commits('anywhere');
    expect(clear).toMatchObject({ viewId: 'bar', value: null });
    expect(clear).not.toHaveProperty('correlationId');
    view.dispose();
  });

  it('two clear-alls are two commits, and no host randomness is asked for either', async () => {
    const randomUUID = vi.fn(() => '00000000-0000-4000-8000-000000000000');
    vi.stubGlobal('crypto', { randomUUID });
    const base = makeDashboardDef();
    const session = buildDashboard({ ...base, actors: { ...base.actors, bar2: { actor: 'user', label: 'Category again' } } }).createSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    for (let round = 0; round < 2; round++) {
      await selectThree(session);
      await view.refresh();
      await view.clearAll();
    }
    expect(session.commits('anywhere').filter((c) => c.viewId === 'selections:clear').map((c) => c.id)).toEqual(['s4', 's8']);
    expect(randomUUID).not.toHaveBeenCalled();
    view.dispose();
  });
});
