import { describe, expect, it, vi } from 'vitest';
import { applySurfaceDelta, vizAsTools } from 'vizfootprint/agent';
import { buildDashboard } from 'vizfootprint/def';
import { deserializeLog, serializeLog } from 'vizfootprint/log';
import * as recordIndex from '../log/recordIndex.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

const here = 'viz.whats_here';
const selectionParts = { of: ['activeSelections', 'clearedSelections'] };

describe('opt-in selection actors', () => {
  it('serves the recorded selection and clear actors through the public port and replay', async () => {
    const dashboard = buildDashboard(makeDashboardDef());
    const session = dashboard.createSession();
    const ordinary = vizAsTools(session);
    const attributed = vizAsTools(session, { selectionActors: true, as: 'system' });
    const selection = await session.dispatch({
      verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120],
      cause: { requestedBy: 'user', computedBy: 'agent', intent: 'private selection intent' },
    });
    if (!selection.ok || !selection.commit) throw new Error('Expected the brush to land');
    const selectedAt = selection.commit.id;
    const active = { viewId: 'scatter', field: 'price', kind: 'interval', value: [60, 120], commitId: selectedAt };
    expect(attributed.tools()).toEqual(ordinary.tools());
    expect(await ordinary.call(here, selectionParts)).toMatchObject({ activeSelections: [active] });
    expect((await session.overview()).activeSelections[0]).not.toHaveProperty('requestedBy');
    const ordinaryReport = await ordinary.call(here, selectionParts);
    expect(JSON.stringify(ordinaryReport)).toBe(JSON.stringify(
      await vizAsTools(session, { selectionActors: false }).call(here, selectionParts),
    ));
    expect(JSON.stringify(ordinaryReport)).not.toContain('requestedBy');
    const landing = selection.commit.cause;
    expect(landing).toMatchObject({ requestedBy: 'user', computedBy: 'agent' });
    expect(await attributed.call(here, selectionParts)).toMatchObject({
      activeSelections: [{ ...active, requestedBy: landing.requestedBy, computedBy: landing.computedBy }],
    });
    const held = await attributed.call(here) as Record<string, unknown>;
    const replacement = await session.dispatch({
      verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120],
      cause: { requestedBy: 'system', computedBy: 'user' },
    });
    if (!replacement.ok || !replacement.commit) throw new Error('Expected the repeated brush to land');
    const delta = await attributed.call(here, { since: held['asOf'] }) as Record<string, unknown>;
    expect(delta).toMatchObject({
      activeSelections: [{ ...active, commitId: replacement.commit.id, requestedBy: 'system', computedBy: 'user' }],
    });
    expect(applySurfaceDelta(held, delta)).toEqual({ ok: true, answer: await attributed.call(here) });

    const cleared = await session.dispatch({
      verb: 'filter', viewId: 'scatter', field: 'price', range: null,
      cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'private clear intent' },
    });
    if (!cleared.ok || !cleared.commit) throw new Error('Expected the clear to land');
    const clearedAt = cleared.commit.id;
    expect((await session.overview()).clearedSelections[0]).not.toHaveProperty('clearedByActor');
    const ordinaryClear = await ordinary.call(here, selectionParts);
    expect(JSON.stringify(ordinaryClear)).not.toContain('clearedByActor');
    const report = await attributed.call(here, selectionParts);
    expect(report).toMatchObject({
      activeSelections: [], clearedSelections: [{ viewId: 'scatter', clearedBy: clearedAt, clearedByActor: 'agent' }],
    });
    expect(JSON.stringify(report)).not.toContain('private clear intent');

    const restored = dashboard.createSession();
    await restored.replay(deserializeLog(serializeLog(session.log.records)));
    const restoredPort = vizAsTools(restored, { selectionActors: true });
    expect(await restoredPort.call(here, selectionParts)).toMatchObject({
      clearedSelections: [{ clearedBy: clearedAt, clearedByActor: 'agent' }],
    });
    restored.seek(selectedAt);
    expect(await restoredPort.call(here, selectionParts)).toMatchObject({
      activeSelections: [{ ...active, requestedBy: landing.requestedBy, computedBy: landing.computedBy }],
      clearedSelections: [],
    });
  });

  it('says who approved a selection in force, only when its commit holds an approval', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const attributed = vizAsTools(session, { selectionActors: true });
    const agent = { requestedBy: 'agent', computedBy: 'agent' } as const;
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause: agent }, { as: 'agent', approval: { by: 'user', approver: 'reviewer-7' } });
    await session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120], cause: agent }, { as: 'agent' });
    const report = await attributed.call(here, selectionParts) as { activeSelections: Record<string, unknown>[] };
    const [approved, plain] = report.activeSelections;
    expect(approved).toMatchObject({ viewId: 'bar', requestedBy: 'agent', computedBy: 'agent', approvedBy: 'user' });
    expect(plain).toMatchObject({ viewId: 'scatter', requestedBy: 'agent', computedBy: 'agent' });
    expect(plain).not.toHaveProperty('approvedBy');
    // the host's label for the approver is not served
    expect(JSON.stringify(report)).not.toContain('reviewer-7');
    // a port that did not opt in, and the session's plain overview, say nothing of it
    expect(JSON.stringify(await vizAsTools(session).call(here, selectionParts))).not.toContain('approvedBy');
    expect(JSON.stringify((await session.overview()).activeSelections)).not.toContain('approvedBy');
    expect((await session.overview({ selectionActors: true })).activeSelections[0]).toMatchObject({ approvedBy: 'user' });
  });

  it('leaves both actor fields absent when the original record cannot be found', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause: { requestedBy: 'user', computedBy: 'user' } });
    const attributed = vizAsTools(session, { selectionActors: true });
    const lookup = vi.spyOn(recordIndex, 'recordById');
    try {
      const before = await session.overview();
      expect(lookup).not.toHaveBeenCalled();
      lookup.mockReturnValueOnce(undefined);
      expect(await session.overview({ selectionActors: true })).toEqual(before);
      await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: null, cause: { requestedBy: 'agent', computedBy: 'agent' } });
      lookup.mockReturnValueOnce(undefined);
      const report = await attributed.call(here, selectionParts);
      expect(report).toMatchObject({ clearedSelections: [{ viewId: 'bar' }] });
      expect(JSON.stringify(report)).not.toContain('clearedByActor');
    } finally {
      lookup.mockRestore();
    }
  });
});
