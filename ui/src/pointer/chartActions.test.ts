import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, type VizPrepare, type VizPrepared, type VizToolsPort } from 'vizfootprint/agent';
import { locatePort } from '../contract/locate.js';
import { recordingStage } from './fakes.coverage.helpers.js';
import { createPointer, createVizChartActions, onScreen, type VizChartAction, type VizChartActionsOptions } from './index.js';

const look = { kind: 'hover', viewId: 'shop', field: 'store', value: 'north' } as const;
const pick = { ...look, kind: 'select', intent: 'Compare north' } as const;
const brush = { kind: 'brush', viewId: 'plot', field: 'price', range: [1, 4], intent: 'Inspect segment' } as const;
const yes = async () => ({ approval: { by: 'user' as const } });
const no = async () => ({ decline: { by: 'user' as const } });

function dashboard(extra: Partial<VizChartActionsOptions> = {}) {
  const session = buildDashboard({
    meta: { title: 'Orders' },
    data: { data: { key: 'store', rows: [{ store: 'north', price: 1, n: 4 }, { store: 'west', price: 4, n: 5 }] } },
    actors: { shop: { actor: 'user' }, plot: { actor: 'user' } },
    encodings: [
      { viewId: 'shop', chartKind: 'bar', channels: ['x'], initial: { x: 'store' } },
      { viewId: 'plot', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'n' } },
    ],
  }).createSession();
  const tools = vizAsTools(session, { gestures: ['hover'] });
  const stop = new AbortController(), hover = vi.fn(), ask = vi.fn(yes);
  const options: VizChartActionsOptions = {
    pointer: createPointer({ stage: recordingStage(), frames: null, reducedMotion: () => true,
      where: () => ({ found: true, box: { left: 5, top: 5, width: 50, height: 50 }, from: { x: 7, y: 12 }, to: { x: 45, y: 12 } }),
    }),
    views: id => id === 'shop' ? { element: '#shop', locate: locatePort(), shows: { x: 'store' }, bands: ['x'] }
      : { element: '#plot', locate: locatePort(), shows: { x: 'price', y: 'n' } },
    ask, hover, signal: stop.signal, revision: () => 'r1', ...extra,
  };
  const actions = createVizChartActions(tools, options);
  return { session, tools, options, ask, hover, stop, actions };
}

async function ticket(actions: ReturnType<typeof createVizChartActions>, target: VizChartAction) {
  const offer = await actions.offer(target);
  if (!offer.ok) throw new Error(offer.reason);
  return offer.ticket;
}

describe('host-bound chart actions', () => {
  it('keeps temporary row hover separate from both selection and the person', async () => {
    const { actions, session, hover, ask, stop } = dashboard();
    const start = session.cursor();
    expect(await actions.perform(await ticket(actions, look))).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(hover).toHaveBeenCalledWith({ table: 'data', ids: ['north'] }, 'agent');
    actions.clearHover();
    actions.clearHover();
    expect(hover).toHaveBeenCalledTimes(2);
    expect(hover).toHaveBeenLastCalledWith(null, 'agent');
    await actions.perform(await ticket(actions, look));
    stop.abort();
    expect(hover).toHaveBeenCalledTimes(4);
    expect(hover).toHaveBeenLastCalledWith(null, 'agent');
    expect(ask).not.toHaveBeenCalled();
    expect(session.cursor()).toEqual(start);
    expect(await actions.offer(look)).toMatchObject({ ok: false });
  });

  it.each([pick, brush])('shows and commits a $kind once under reduced motion, after viewer approval', async action => {
    const { actions, session, ask } = dashboard();
    const start = session.cursor();
    const id = await ticket(actions, action);
    expect(session.cursor()).toEqual(start);
    const [result, repeat] = await Promise.all([actions.perform(id), actions.perform(id)]);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(result.commit).toBeTruthy();
    expect(repeat).toEqual({ ok: false, reason: 'unknown_ticket' });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(session.cursor()).not.toEqual(start);
  });

  it('never dispatches a decline, stale proposal, missing placement or arbitrary action', async () => {
    let revision = 'start';
    const { actions, session, options, tools } = dashboard({ ask: no, revision: () => revision });
    const start = session.cursor();
    expect(await actions.perform(await ticket(actions, pick))).toMatchObject({ ok: false, reason: 'DECLINED' });
    const id = await ticket(actions, pick);
    revision = 'next';
    expect(await actions.perform(id)).toMatchObject({ ok: false, reason: 'refresh_context' });
    const missing = createVizChartActions(tools, { ...options, views: () => undefined, ask: yes });
    expect(await missing.perform(await ticket(missing, pick))).toMatchObject({ ok: false, shown: { status: 'no-place' } });
    expect(await actions.offer({ ...look, viewId: 'missing' })).toMatchObject({ ok: false });
    expect(await actions.offer({ ...pick, kind: 'clear' } as unknown as VizChartAction)).toMatchObject({ ok: false, reason: 'unsupported_action' });
    expect(session.cursor()).toEqual(start);
    expect(() => createVizChartActions(tools, { ...options, ask: undefined! })).toThrow(/approval/);
    expect(await createVizChartActions(onScreen(tools, { pointer: options.pointer, views: options.views }), options).offer(pick)).toMatchObject({ ok: false });
  });

  it.each([look, pick])('refuses a stale $kind before lighting a row or asking when reveal changed the data', async target => {
    let stamp = 'before';
    const d = dashboard({ revision: () => stamp, reveal: async () => { await Promise.resolve(); stamp = 'after'; } });
    const drawn = vi.spyOn(d.options.pointer, 'play');
    const wait = vi.spyOn(d.options.pointer, 'wait');
    expect(await d.actions.perform(await ticket(d.actions, target))).toEqual({ ok: false, reason: 'refresh_context' });
    for (const callback of [drawn, wait, d.hover, d.ask]) expect(callback).not.toHaveBeenCalled();
  });

  it.each([look, pick, brush])('rechecks a queued $kind before any positive hover, caption or drawing', async target => {
    let stamp: string | null = 'before';
    const captions = vi.fn();
    const d = dashboard({ revision: () => stamp, captions });
    const play = vi.spyOn(d.options.pointer, 'play'), wait = vi.spyOn(d.options.pointer, 'wait');
    const result = d.actions.perform(await ticket(d.actions, target));
    queueMicrotask(() => { stamp = null; });
    expect(await result).toMatchObject({ ok: false, reason: 'refresh_context' });
    for (const callback of [d.hover, d.ask, captions, play, wait]) expect(callback).not.toHaveBeenCalled();
  });

  it.each(['light', 'caption', 'lookup'])('cannot paint after a change inside the %s callback', async hook => {
    let stamp = 'before';
    const revoke = () => { stamp = 'after'; };
    const d = dashboard({
      revision: () => stamp,
      hover: () => { if (hook === 'light') revoke(); },
      captions: () => { if (hook === 'caption') revoke(); },
      views: () => { if (hook === 'lookup') revoke(); return undefined; },
    });
    const play = vi.spyOn(d.options.pointer, 'play');
    expect(await d.actions.perform(await ticket(d.actions, look))).toMatchObject({ ok: false, reason: 'refresh_context' });
    expect(play).not.toHaveBeenCalled();
  });

  it('stops before asking when the revision changes during pointer travel', async () => {
    let revision = 'old';
    const d = dashboard({ revision: () => revision });
    const wait = d.options.pointer.wait;
    vi.spyOn(d.options.pointer, 'wait').mockImplementation((...args) => { revision = 'new'; return wait(...args); });
    expect(await d.actions.perform(await ticket(d.actions, pick))).toMatchObject({ ok: false, shown: { status: 'stopped' } });
    expect(d.ask).not.toHaveBeenCalled();
  });

  it('rejects missing typed cells and incomplete or mixed intervals in a JavaScript host', async () => {
    const { actions } = dashboard();
    for (const invalid of [
      { ...look, field: '' }, { ...look, viewId: null }, { ...look, value: undefined }, { ...pick, value: null },
      ...[null, [1], [1, 'x'], [NaN, 2], [1, Infinity]].map(range => ({ ...brush, range })),
    ]) expect(await actions.offer(invalid as unknown as VizChartAction)).toEqual({ ok: false, reason: 'invalid_target' });
    for (const value of [false, 0]) expect(await actions.offer({ ...pick, value })).not.toHaveProperty('reason', 'invalid_target');
    expect(await actions.offer({ ...brush, range: ['2026-05-01', '2026-05-02'] })).not.toHaveProperty('reason', 'invalid_target');
  });

  it('does not ask when the target is covered at the initial wait', async () => {
    const d = dashboard({ pointer: createPointer({ frames: null, stage: recordingStage(),
      where: () => ({ found: false, status: 'not-seen', says: 'Covered' }),
    }) });
    expect(await d.actions.perform(await ticket(d.actions, pick))).toMatchObject({ ok: false, shown: { status: 'not-seen' } });
    expect(d.ask).not.toHaveBeenCalled();
  });

  it('rechecks after a host clears a previous highlight, before revealing the next view', async () => {
    let stamp: string | null = 'current';
    const reveal = vi.fn();
    const d = dashboard({ revision: () => stamp, reveal, hover: state => {
      if (state === null) { stamp = null; throw Error('view closed'); }
    } });
    await d.actions.perform(await ticket(d.actions, look));
    expect(await d.actions.perform(await ticket(d.actions, pick))).toMatchObject({ ok: false, reason: 'refresh_context' });
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(d.ask).not.toHaveBeenCalled();
  });

  it('respects cancellation, session movement and grant replacement during a question', async () => {
    for (const change of ['abort', 'move', 'revision', 'decline']) {
      let revision = 'a';
      const d = dashboard({ revision: () => revision, ask: async () => {
        if (change === 'abort') d.stop.abort();
        else if (change === 'move') await d.tools.call('viz.dispatch', { verb: 'select', viewId: 'shop', field: 'store', value: 'west', intent: 'Another view' });
        else revision = 'b';
        return change === 'decline' ? no() : yes();
      } });
      const before = d.session.log.records.length;
      expect(await d.actions.perform(await ticket(d.actions, pick))).toMatchObject({ ok: false });
      expect(d.session.log.records.length - before).toBe(change === 'move' ? 1 : 0);
    }
  });

  it('rejects cross-viewer tickets, missing grants, stale preparation and more than 24 pending offers', async () => {
    let stamp = 'before';
    const { actions, tools, options } = dashboard({ revision: () => stamp });
    const foreign = dashboard().actions;
    expect(await foreign.perform(await ticket(actions, pick))).toMatchObject({ ok: false });
    expect(await createVizChartActions(tools, { ...options, revision: () => null }).offer(pick)).toMatchObject({ ok: false });
    let r = 0;
    expect(await createVizChartActions(tools, { ...options, revision: () => String(++r) }).offer(pick)).toMatchObject({ ok: false });
    for (let i = 1; i < 24; i++) await ticket(actions, pick);
    expect(await actions.offer(pick)).toEqual({ ok: false, reason: 'too_many_offers' });
    stamp = 'after';
    expect(await actions.offer(pick)).toMatchObject({ ok: true });
  });

  it('checks the fresh offer again if retiring other offers changes access', async () => {
    let r = 'x', reads = 0;
    const { actions } = dashboard({ revision: () => { if (r === 'y' && ++reads > 2) r = 'z'; return r; } });
    for (let i = 0; i < 24; i++) await ticket(actions, pick);
    r = 'y';
    expect(await actions.offer(pick)).toEqual({ ok: false, reason: 'refresh_context' });
  });

  it('rechecks even after the final highlight callback and before dispatch', async () => {
    let revision = 'old';
    const stage = recordingStage();
    const d = dashboard({ revision: () => revision, pointer: createPointer({ frames: null, stage,
      where: () => ({ found: true, box: { left: 3, top: 4, width: 10, height: 12 }, from: { x: 8, y: 9 }, to: { x: 8, y: 9 } }),
    }), ask: () => {
      vi.spyOn(stage, 'highlight').mockImplementation(() => { revision = 'changed'; });
      return yes();
    } });
    const before = d.session.cursor();
    expect(await d.actions.perform(await ticket(d.actions, pick))).toMatchObject({ ok: false, reason: 'refresh_context' });
    expect(d.session.cursor()).toEqual(before);
  });

  it('cannot fall back to an unapproved write, or serve a hover after a change during the read', async () => {
    for (const kind of ['unrecorded', 'read', 'reveal', 'unsupported']) {
      let revision = 'v1';
      const { tools, options } = dashboard();
      const land = vi.fn(async () => {
        if (kind === 'read') revision = 'v2';
        return { ok: false, reason: 'NOTHING_TO_APPROVE' };
      });
      const port: VizToolsPort & VizPrepare = { ...tools, async prepare(name, args) {
        const held = await tools.prepare(name, args) as Extract<VizPrepared, { status: 'ready' }>;
        return { ...held, land, stale: kind === 'unsupported' ? undefined : held.stale };
      } };
      const actions = createVizChartActions(port, { ...options, revision: () => revision, hover: undefined,
        reveal: () => { if (kind === 'reveal') revision = 'v2'; } });
      if (kind === 'unsupported') {
        expect(await actions.offer(pick)).toMatchObject({ ok: false, reason: 'unsupported_port' });
        continue;
      }
      const reply = await actions.perform(await ticket(actions, kind === 'unrecorded' ? pick : look));
      expect(reply).toMatchObject({ ok: false, reason: kind === 'unrecorded' ? 'approval_required' : 'refresh_context' });
      expect(land).toHaveBeenCalledTimes(kind === 'reveal' ? 0 : 1);
    }
  });
});
