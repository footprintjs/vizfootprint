/**
 * A SESSION ID IS UNIQUE WITHIN ITS DASHBOARD, AND NOWHERE ELSE.
 *
 * | case                                   | ids                 | what holds                                                     |
 * |----------------------------------------|---------------------|----------------------------------------------------------------|
 * | two sessions on one dashboard          | `sess1`, `sess2`    | the counter is the dashboard's                                 |
 * | two dashboards of one definition       | `sess1`, `sess1`    | each build makes its own counter                               |
 * | a grant for one, a history of the other| equal ids           | the reader compares the session OBJECT: refused                |
 * | each reader on its own history         | equal ids           | each delivers its own acts, never the other's                  |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { openHistoryReader, openOrderedHistory } from 'vizfootprint/session';
import { makeDashboardDef } from './dashboard.fixture.js';
import { memoryStore } from './orderedHistory/undo/public.fixture.mjs';

const cause = { requestedBy: 'user', computedBy: 'user' };
const identity = (stream) => ({ stream, generation: 'one', dataRevision: 'rows' });
const grantFor = (session) => ({ session, reader: 'reader', revision: 'policy', allows: () => true });
/** A reader whose grant stays the one it was opened with (a reader asks for it on every call, and a new object is a new grant). */
const readerOf = (history, session = history.session) => {
  const grant = grantFor(session);
  return openHistoryReader(history, memoryStore(), () => grant);
};

/** Every act a reader delivers on its first page. */
function firstPage(reader) {
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  return JSON.parse(reader.page(id)).acts;
}

describe('session ids', () => {
  it('are numbered within one dashboard', () => {
    const dashboard = buildDashboard(makeDashboardDef());
    expect([dashboard.createSession().id, dashboard.createSession().id]).toEqual(['sess1', 'sess2']);
  });

  it('start again on every built dashboard, even of one definition', () => {
    const one = buildDashboard(makeDashboardDef()).createSession();
    const other = buildDashboard(makeDashboardDef()).createSession();
    expect(one.id).toBe('sess1');
    expect(other.id).toBe('sess1');
    expect(one).not.toBe(other);
  });
});

describe('a history reader is bound to its session object, not to its id', () => {
  it('refuses another dashboard\'s history handed with this session\'s grant, though both are sess1', async () => {
    const one = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity('one'));
    const other = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity('other'));
    await other.session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }, { as: 'user' });
    expect(one.session.id).toBe(other.session.id);

    expect(() => readerOf(other, one.session)).toThrow('history grant unavailable');
    expect(() => readerOf(one, other.session)).toThrow('history grant unavailable');
  });

  it('each reader delivers its own session\'s acts and never the other\'s', async () => {
    const one = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity('one'));
    const other = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity('other'));
    await one.session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }, { as: 'user' });
    await other.session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause }, { as: 'user' });
    await other.session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause }, { as: 'user' });

    const fromOne = firstPage(readerOf(one));
    const fromOther = firstPage(readerOf(other));
    expect(fromOne.map((act) => act.value)).toEqual(['Work']);
    expect(fromOther.map((act) => act.value)).toEqual(['Party', 'Formal']);
  });
});
