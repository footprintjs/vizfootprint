/**
 * The in-process adapter path carries a commit's data stamp: a session over a
 * table with a declared source lands stamped commits, and the view shows them.
 */
import { describe, it, expect } from 'vitest';
import { createSessionView, sessionSource } from './sessionView.js';
import { buildDashboard } from 'vizfootprint/def';
import { makeDashboardDef, SAMPLE_ROWS } from '../../../src/session/dashboard.fixture.js';

describe('the data stamp on the in-process path', () => {
  it('a commit over a source-declared table carries the version it was true of; the view maps it and marks nothing moved', async () => {
    const dash = buildDashboard({ ...makeDashboardDef(), data: { data: { source: { format: 'rows', via: 'inline', at: SAMPLE_ROWS } } } });
    const session = dash.createSession();
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: { requestedBy: 'user', computedBy: 'user' } });
    const view = createSessionView(sessionSource(session));
    await view.refresh();
    const [commit] = view.getState().commits;
    expect(commit?.data).toEqual({ data: dash.sources['data']!.version });
    expect(commit?.dataMoved).toBe(false);
    view.dispose();
  });
  it.each([
    ['hash:fe12abcd', 'hash:abcdef34'],
    ['inline:2255-f4815fa1', 'inline:5-4f9f2cab'],
  ])('replays saved table %s and resource %s and leaves the past count unjudged', async (tableVersion, resourceVersion) => {
    const def = { ...makeDashboardDef(), data: { data: { source: { format: 'rows' as const, via: 'inline' as const, at: SAMPLE_ROWS } } },
      resources: { manual: { via: 'inline' as const, format: 'text' as const, at: 'hello' } } };
    const session = buildDashboard(def).createSession();
    for (const value of ['Formal', 'Work']) {
      await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause: { requestedBy: 'user', computedBy: 'user' } });
    }
    const archived = session.log.records.map(c => ({ ...c, data: { data: tableVersion }, resources: { manual: resourceVersion } }));
    const reopened = buildDashboard(def).createSession();
    expect((await reopened.replay(JSON.stringify(archived))).ok).toBe(true);
    reopened.seek(archived[0]!.id);
    const view = createSessionView(sessionSource(reopened));
    await view.refresh();
    expect(view.getState().commits[0]).toMatchObject({ data: archived[0]!.data, resources: archived[0]!.resources,
      dataNotJudged: ['data'], resourcesNotJudged: ['manual'] });
    expect(view.getState().notJudged).toContainEqual({ table: 'data', reason: 'version-incomparable' });
    view.dispose();
  });

});
