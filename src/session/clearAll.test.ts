/**
 * `clearAllActions` — every selection in force, each cleared kind-faithfully (the clear `clearAction` makes for
 * its kind), in order; more than one under one group id, asked once; one selection under none. Landed, the acts leave nothing in force, whatever
 * the kinds (an independent oracle: the session's own overview after the land).
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { makeNetworkDef, NETWORK_RELATIONS } from '../def/network.fixture.js';
import { clearAllActions, type DispatchAction, type InteractionSession } from './index.js';

const cause = { requestedBy: 'user', computedBy: 'user', intent: 'clear all' } as const;

async function landAll(s: InteractionSession, acts: readonly DispatchAction[]): Promise<void> {
  for (const act of acts) {
    const r = await s.dispatch(act);
    if (!r.ok) throw new Error(JSON.stringify(r.rejection));
  }
}

describe('clearAllActions', () => {
  it('nothing in force: no act', () => {
    let asked = 0;
    expect(clearAllActions([], cause, () => `g${++asked}`)).toEqual([]);
    expect(asked).toBe(0);
  });

  it('one act per kind, the clear each kind is made with; more than one under one group id, asked once', () => {
    let asked = 0;
    const acts = clearAllActions([
      { viewId: 'a', kind: 'point', field: 'f' },
      { viewId: 'b', kind: 'interval', field: 'f' },
      { viewId: 'c', kind: 'match', field: 'f' },
      { viewId: 'd', kind: 'cell', field: 'x × y', fields: ['x', 'y'] },
      { viewId: 'e', kind: 'neighbourhood', field: 's × t', fields: ['s', 't'] },
    ], cause, () => `g${++asked}`);
    expect(asked).toBe(1);
    expect(acts).toEqual([
      { verb: 'select', viewId: 'a', field: 'f', value: null, cause, correlationId: 'g1' },
      { verb: 'filter', viewId: 'b', field: 'f', range: null, cause, correlationId: 'g1' },
      { verb: 'select', viewId: 'c', field: 'f', values: null, cause, correlationId: 'g1' },
      { verb: 'select', viewId: 'd', fields: ['x', 'y'], values: null, cause, correlationId: 'g1' },
      { verb: 'select', viewId: 'e', field: 's', seed: null, cause, correlationId: 'g1' },
    ]);
    // one selection is one step: no group, and none is asked for
    expect(clearAllActions([{ viewId: 'a', kind: 'point', field: 'f' }], cause, () => `g${++asked}`)).toEqual([{ verb: 'select', viewId: 'a', field: 'f', value: null, cause }]);
    expect(asked).toBe(1);
    // no group given: none carries one
    expect(clearAllActions([{ viewId: 'a', kind: 'point', field: 'f' }, { viewId: 'b', kind: 'point', field: 'f' }], cause).some((a) => 'correlationId' in a)).toBe(false);
  });

  it('landed over every kind a dashboard holds, nothing is in force afterwards', async () => {
    const s = buildDashboard(makeDashboardDef()).createSession();
    const as = { cause };
    await landAll(s, [
      { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', ...as },
      { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], ...as },
      { verb: 'select', viewId: 'cluster', field: 'category', values: ['Work'], ...as },
    ]);
    await landAll(s, [{ verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [[50, 70], [1, 2]], ...as }]);
    const live = (await s.overview()).activeSelections;
    expect(live.map((l) => l.kind).sort()).toEqual(['cell', 'match', 'point']);
    await landAll(s, clearAllActions(live, cause, () => 'g'));
    expect((await s.overview()).activeSelections).toEqual([]);
    expect(s.log.records.slice(-3).map((r) => r.correlationId)).toEqual(['g', 'g', 'g']);
  });

  it('a walk is cleared by naming its first endpoint with a null seed', async () => {
    const s = buildDashboard(makeNetworkDef(undefined, { relations: NETWORK_RELATIONS, capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'interval', 'match', 'neighbourhood'] }] })).createSession();
    const r = await s.dispatch({ verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', cause });
    expect(r.ok).toBe(true);
    const live = (await s.overview()).activeSelections;
    expect(live.map((l) => l.kind)).toEqual(['neighbourhood']);
    await landAll(s, clearAllActions(live, cause));
    expect((await s.overview()).activeSelections).toEqual([]);
  });
});
