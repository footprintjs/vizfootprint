/**
 * AN ACT THAT NAMES `asOf` LANDS ONLY WHERE THE SESSION STANDS AT THAT STAMP — judged at the door and again at the
 * commit. Every probe door reads the engine between the two, so another act can land meanwhile; the second
 * judgement, with nothing awaited before the commit, refuses it. A navigate that names `asOf` is judged the same
 * way: a layout note's door is synchronous, and a window's door reads the engine first, so it judges again before
 * its commit. An act that names none is not judged.
 *
 * | door                       | two acts naming one stamp, in flight together | navigate                     |
 * |----------------------------|-----------------------------------------------|------------------------------|
 * | point, match, interval     | one lands, the other is `stale-offer`         |                              |
 * | cell, neighbourhood        | one lands, the other is `stale-offer`         |                              |
 * | layout note                |                                               | current lands, stale refused, none not judged |
 * | window                     | one lands, the other is `stale-offer`         | stale refused, also a reset that would land nothing |
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard, layerAddress, type DashboardDef } from '../def/index.js';
import { makeNetworkDef, NETWORK_RELATIONS } from '../def/network.fixture.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import type { DispatchAction, InteractionSession } from './index.js';

const cause: Cause = { requestedBy: 'agent', computedBy: 'agent' };
const WALKS: DashboardDef['capabilities'] = [{ viewId: 'net', canProbe: true, encodings: ['point', 'interval', 'match', 'neighbourhood'] }];
const dresses = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const network = (): InteractionSession => buildDashboard(makeNetworkDef(undefined, { relations: NETWORK_RELATIONS, capabilities: WALKS })).createSession();
const EDGES = layerAddress('net', 'edges');

/** An act without its cause and position, which each case adds. */
type Act = Readonly<Record<string, unknown>>;
const CASES: readonly (readonly [string, () => InteractionSession, Act, Act])[] = [
  ['point', dresses, { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' }, { verb: 'select', viewId: 'bar', field: 'category', value: 'Party' }],
  ['match', dresses, { verb: 'select', viewId: 'cluster', field: 'category', values: ['Party'] }, { verb: 'select', viewId: 'cluster', field: 'category', values: ['Work'] }],
  ['interval', dresses, { verb: 'filter', viewId: 'scatter', field: 'price', range: [50, 60] }, { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 70] }],
  ['cell', dresses, { verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [[50, 70], [1, 2]] }, { verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [[70, 90], [1, 2]] }],
  ['neighbourhood', network, { verb: 'select', viewId: EDGES, field: 'source', seed: 'cold' }, { verb: 'select', viewId: EDGES, field: 'source', seed: 'flu' }],
] as const;

describe('a named position is judged again at the commit', () => {
  for (const [door, make, a, b] of CASES) {
    it(`${door}: two acts naming one stamp, in flight together — one lands, the other is refused at its commit`, async () => {
      const s = make();
      const asOf = (await s.overview()).asOf;
      const [first, second] = await Promise.all([a, b].map((act) => s.dispatch({ ...act, cause, asOf } as DispatchAction)));
      expect(first!.ok).toBe(true);
      expect(second!.ok).toBe(false);
      if (!second!.ok) {
        expect(second!.rejection).toMatchObject({ code: 'stale-offer', detail: `asOf ${asOf} is stale — the position moved since whats_here answered; the current position is o-s1` });
      }
      expect(s.log.records).toHaveLength(1);
    });

    it(`${door}: the same two acts naming no stamp are bound to the position they read: the second is refused`, async () => {
      const s = make();
      const answers = await Promise.all([a, b].map((act) => s.dispatch({ ...act, cause } as DispatchAction)));
      expect(answers.map((r) => r.ok)).toEqual([true, false]);
      expect(s.log.records).toHaveLength(1);
    });
  }
});

describe('a navigate that names `asOf`', () => {
  const note = (asOf?: string): DispatchAction => ({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', cause, ...(asOf !== undefined ? { asOf } : {}) });

  it('lands at the current stamp, is refused at a stale one in the words a select is, and is not judged when it names none', async () => {
    const s = dresses();
    expect((await s.dispatch(note('o-root'))).ok).toBe(true);
    const stale = await s.dispatch(note('o-root'));
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.rejection).toMatchObject({ code: 'stale-offer', op: 'navigate', detail: 'asOf o-root is stale — the position moved since whats_here answered; the current position is o-s1' });
    expect((await s.dispatch(note())).ok).toBe(true);
    expect(s.log.records).toHaveLength(2);
  });

  it('a session that requires an offer does not require one of a navigate', async () => {
    const s = buildDashboard(makeDashboardDef()).createSession({ requireOffer: true });
    expect((await s.dispatch(note())).ok).toBe(true);
  });
});

describe('a window that names `asOf`', () => {
  const win = (x: readonly [number, number] | null, asOf?: string): DispatchAction => ({ verb: 'navigate', viewId: 'scatter', window: { x: x === null ? null : [...x] }, cause, ...(asOf !== undefined ? { asOf } : {}) });

  it('two windows naming one stamp, in flight together — one lands, the other is refused at its commit', async () => {
    const s = dresses();
    const asOf = (await s.overview()).asOf;
    const [first, second] = await Promise.all([s.dispatch(win([50, 60], asOf)), s.dispatch(win([60, 70], asOf))]);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.rejection).toMatchObject({ code: 'stale-offer', op: 'navigate', detail: `asOf ${asOf} is stale — the position moved since whats_here answered; the current position is o-s1` });
    }
    expect(s.log.records).toHaveLength(1);
  });

  it('the same two windows naming no stamp are bound to the position they read: the second is refused', async () => {
    const s = dresses();
    const answers = await Promise.all([s.dispatch(win([50, 60])), s.dispatch(win([60, 70]))]);
    expect(answers.map((r) => r.ok)).toEqual([true, false]);
    expect(s.log.records).toHaveLength(1);
  });

  it('a stale stamp is refused at the door, and so is a reset that would land nothing', async () => {
    const s = dresses();
    expect((await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause })).ok).toBe(true);
    for (const stale of [win([50, 60], 'o-root'), win(null, 'o-root')]) {
      const answer = await s.dispatch(stale);
      expect(answer.ok).toBe(false);
      if (!answer.ok) expect(answer.rejection).toMatchObject({ code: 'stale-offer', op: 'navigate' });
    }
    expect(s.log.records).toHaveLength(1);
    expect((await s.dispatch(win([50, 60], 'o-s1'))).ok).toBe(true);
  });
});
