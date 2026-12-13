// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { createVizDashboardAssistant, screenLeaders, type ScreenSelection } from './index.js';
import { focusRead } from './screenLinks.js';

const target = { viewId: 'visitors', label: 'North' };
const views = [target.viewId, 'other'].map(viewId => ({ viewId, title: 'Visits', field: 'area', unit: 'people' }));
afterEach(() => { document.body.replaceChildren(); });
function fixture({ reversed = false, linkFocus = true } = {}) {
  const state = {
    current: { ...target, rowCount: 1 } as ScreenSelection | null,
    value: 5, grant: 'viewer' as string | null,
  };
  const dashboard = { revision: 1, dataVersion: 2, charts: views, omittedCharts: 0 };
  const app = createVizDashboardAssistant({ read: () => dashboard, forTurn: () => ({ ...dashboard, kind: 'full' }) }, {
    charts: reversed ? [...views].reverse() : views, linkFocus,
    scope: () => state.grant, focus: () => state.current, focusTables: ['table'], revision: () => '1', pages: true,
  });
  for (const { viewId } of views) {
    const element = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    element.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect;
    app.bar(viewId).attach(() => ({
      element, viewId, field: 'area', omitted: 0, locate: () => ({ found: false, reason: 'no-mark', words: 'Not drawn' }),
      bars: [
        { label: 'North', measure: viewId === 'other' ? 6 : state.value, outline: 'none' },
        { label: 'West', measure: 5, outline: 'none' },
        { label: 'South', measure: 3, outline: 'none' },
      ],
    }));
  }
  return { app, state };
}

it.each([false, true])('uses the granted view when titles and labels match, reversed=%s', async reversed => {
  const { app, state } = fixture({ reversed });
  const c = reversed ? 'c2' : 'c1';
  const turn = await app.prepareWithMeasurements();
  const first = turn.measurements;
  if (!first.ok || first.kind !== 'full') throw Error();
  const north = first.marks.find(m => m.chart === c && m.label === target.label)!;
  expect(north.measure).toBe(5);
  expect(turn.packet.focus?.selection).toEqual({ ...target, rowCount: 1, mark: north.mark, snapshot: first.snapshot, chart: c });
  expect(turn.leaders(c)).toEqual(screenLeaders(first, c));
  expect(turn.leaders(c)).toMatchObject({ measure: 5, leaders: [{ label: 'North' }, { label: 'West' }] });
  turn.acknowledge(turn.packet.focus!.selection);
  state.current = null;
  state.value = 8;
  const follow = await app.prepareWithMeasurements(true);
  const delta = follow.measurements;
  if (!delta.ok || delta.kind !== 'delta') throw Error();
  const mark = delta.markIds[first.marks.indexOf(north)];
  expect(mark).not.toEqual(north.mark);
  expect(follow.packet.focus?.lastDelivered).toEqual({ ...target, chart: c, snapshot: delta.snapshot, mark });
  expect(follow.leaders(c)).toMatchObject({ measure: 8, leaders: [{ label: 'North', mark }] });
  expect(turn.leaders(c)).toEqual({ ok: false, reason: 'refresh_context' });
  follow.acknowledge();
  const compact = await app.prepareWithMeasurements(false, { keepDelivered: true });
  expect(compact.measurements).toMatchObject({ kind: 'full' });
  expect(compact.packet.focus?.lastDelivered).toMatchObject({ ...target, chart: c });
  expect(compact.packet.focus?.lastDelivered?.mark).not.toBe(mark);
  expect(await compact.call('point_at_mark', { snapshot: delta.snapshot, mark })).toMatchObject({ reason: 'refresh_context' });
  state.grant = null;
  expect(compact.leaders(c)).toEqual({ ok: false, reason: 'refresh_context' });
  app.dispose();
});

it('uses only current page labels and keeps untargeted charts unlinked', async () => {
  const { app } = fixture();
  const turn = app.prepare();
  expect(turn.leaders('c1')).toEqual({ ok: false, reason: 'unavailable' });
  const full = await turn.call('chart_context');
  expect(full.focus).toMatchObject({ selection: { chart: 'c1', snapshot: full.snapshot, mark: expect.any(String) } });
  (full.marks as { measure: number }[])[0]!.measure = 17;
  expect(turn.leaders('c1')).toMatchObject({ measure: 5 });
  const other = await turn.call('chart_context', { chart: 'c2' });
  expect(other.focus).toEqual(turn.packet.focus);
  const off = await turn.call('chart_context', { chart: 'c1', offset: 1, limit: 1 });
  expect(off.focus).toEqual({ selection: { ...target, rowCount: 1, chart: 'c1', snapshot: off.snapshot }, lastDelivered: null });
  expect(turn.leaders('c1')).toEqual({ ok: false, reason: 'incomplete' });
  const hit = await turn.call('chart_context', { chart: 'c1', offset: 0, limit: 1 });
  expect(hit.focus).toMatchObject({ selection: { snapshot: hit.snapshot, mark: expect.any(String) } });
  const textOnly = {textOnly:true};
  expect(await turn.finding(String(hit.snapshot), {subject:'selection'}, textOnly)).toMatchObject({
    ok:true, action:'none', facts:{values:[{label:'North',measure:5}]},
  });
  expect(await turn.finding(String(hit.snapshot), {subject:'selection',peerLabel:'South'}, textOnly))
    .toEqual({ok:false,reason:'missing_or_ambiguous'});
  expect(await turn.finding(String(hit.snapshot), {subject:'selection',against:'leader'}, textOnly))
    .toEqual({ok:false,reason:'incomplete'});
  expect(await turn.call('chart_context', { chart: 'c1', offset: 4 })).toEqual({ ok: false, reason: 'bad_arguments' });
  expect(turn.leaders('c1').ok).toBe(false);
  app.dispose();
});

it('withholds point IDs for a table, empty selection or missing label', async () => {
  const { app, state } = fixture();
  state.current = { viewId: 'table', source: 'table', label: 'North', rowCount: 1 };
  expect((await app.prepareWithMeasurements()).packet.focus?.selection).toEqual(state.current);
  for (const row of [{ ...target, rowCount: 0 }, { ...target, rowCount: 1, label: 'Missing' }]) {
    state.current = row;
    const focus = (await app.prepareWithMeasurements()).packet.focus?.selection;
    expect(focus).toEqual({ ...row, chart: 'c1', snapshot: expect.any(String) });
  }
  app.dispose();
});

it('keeps the unlinked default packet and tool response, and never returns stale or oversized links', async () => {
  const { app, state } = fixture({ linkFocus: false });
  const turn = await app.prepareWithMeasurements();
  expect(turn.packet.focus?.selection).toEqual(state.current);
  expect(await turn.call('chart_context')).not.toHaveProperty('focus');
  const links = focusRead();
  const focus = turn.packet.focus!;
  expect(links.link(focus, 'expired')).toBe(focus);
  const oversized = { ok: true, snapshot: 'other', data: 'x'.repeat(4096) };
  expect(links.reply(oversized, focus)).toBe(oversized);
  expect(links.reply({ ok: true }, focus)).toEqual({ ok: true });
  app.dispose();
});

it('dispatches a linked finding only on its current turn and retains a failed landing', async () => {
  const { app } = fixture();
  const first = app.prepare();
  const subject = { chart: 'c1', label: 'North' };
  expect(await first.showFinding({ subject, snapshot: 'unknown' })).toEqual({ ok: false, reason: 'refresh_context' });
  const turn = await app.prepareWithMeasurements();
  const snapshot = turn.packet.focus!.selection!.snapshot!;
  expect(await first.showFinding({ subject, snapshot })).toEqual({ ok: false, reason: 'refresh_context' });
  expect(await turn.showFinding({ subject, snapshot, textOnly: true })).toEqual({ ok: false, reason: 'text_only' });
  expect(await turn.showFinding({ subject, snapshot })).toMatchObject({ ok: false, reason: 'no-place' });
  app.dispose();
});

it('never authorizes a chart link through a conflicting description-only registration', () => {
  const data = { revision: 1, charts: views, omittedCharts: 0 };
  expect(() => createVizDashboardAssistant({ read: () => data, forTurn: () => data }, {
    charts: views, describeOnly: ['visitors'], linkFocus: true, revision: () => 'r',
  })).toThrow('description-only');
});

it('keeps a description-only selection usable without a fabricated mark', async () => {
  const data = { revision: 1, charts: views, omittedCharts: 0 };
  const app = createVizDashboardAssistant({ read: () => data, forTurn: () => data }, {
    charts: views.slice(1), describeOnly: ['visitors'], linkFocus: true, revision: () => 'r',
    focus: () => ({ ...target, rowCount: 2 }),
  });
  const turn = await app.prepareWithMeasurements();
  expect(turn.measurements.ok).toBe(false);
  expect(turn.packet.focus?.selection).toEqual({ ...target, rowCount: 2 });
  app.dispose();
});

it('retires subjects and links when bindings are suspended and resumed', async () => {
  const { app, state } = fixture();
  const before = await app.prepareWithMeasurements();
  before.acknowledge(target);
  state.current = null;
  for (const view of views) {
    app.suspend(view.viewId);
    app.suspend(view.viewId);
  }
  expect(before.leaders('c1').ok).toBe(false);
  const passive = await app.prepareWithMeasurements(false, { keepDelivered: true });
  expect(passive.tools).toEqual([]);
  expect(passive.packet.focus?.lastDelivered).toBeNull();
  passive.acknowledge(target);
  for (const view of views) {
    app.resume(view.viewId);
    app.resume(view.viewId);
  }
  expect(passive.current()).toBe(false);
  const after = await app.prepareWithMeasurements(false, { keepDelivered: true });
  expect(after.packet.focus?.lastDelivered).toBeNull();
  app.dispose();
});

it('rechecks a bound focus on the private projection before an evidence choice', async () => {
  const { app, state } = fixture();
  const turn = await app.prepareWithMeasurements();
  if (!turn.measurements.ok) throw Error('Missing evidence');
  const read = turn.measurements.snapshot;
  expect(await turn.finding(read,{subject:'selection',peerLabel:'South'})).toEqual({ok:false,reason:'pair_unavailable'});
  state.current = null;
  expect(await turn.finding(read,{subject:'selection'})).toEqual({ok:false,reason:'refresh_context'});
  const next = await app.prepareWithMeasurements();
  if (!next.measurements.ok) throw Error('Missing evidence');
  expect(await next.finding(next.measurements.snapshot,{subject:'selection'})).toEqual({
    ok:true,action:'none',display:'not_attempted',reason:'clarify',
  });
  app.dispose();
});

it('denies a text-only reply if the host revokes access while checking display policy', async () => {
  const { app,state }=fixture();
  const turn=await app.prepareWithMeasurements();
  if (!turn.measurements.ok) throw Error('No data');
  const choice = {subject:'selection',peerLabel:'South'};
  expect(await turn.finding(turn.measurements.snapshot,choice,{textOnly:true})).toMatchObject({
    ok:true,action:'none',display:'not_attempted',facts:{firstMinusSecond:2},
  });
  expect(await turn.finding(turn.measurements.snapshot,choice,{
    get textOnly() { state.grant=null; return true; },
  })).toEqual({ok:false,reason:'refresh_context'});
  app.dispose();
});

it('never treats an inherited table discriminator as a chart selection or delivered chart', async () => {
  let seen = 0;
  class Pick {
    get source() { seen++; return 'table' as const; }
    viewId = target.viewId;
    label = target.label;
    rowCount = 1;
  }
  const {app,state}=fixture();
  const pick = new Pick();
  const turn=await app.prepareWithMeasurements();
  expect(()=>turn.acknowledge(pick)).toThrow('View unavailable');
  state.current=pick;
  expect(()=>app.prepare()).toThrow('View unavailable');
  expect(seen).toBe(0);
  state.current={...target,source:'table',rowCount:1};
  expect(()=>app.prepare()).toThrow('View unavailable');
  state.current={viewId:'table',label:'North',source:'table',rowCount:1};
  const approved=await app.prepareWithMeasurements();
  expect(approved.packet.focus?.selection).toEqual(state.current);
  expect(approved.packet.focus?.selection).not.toHaveProperty('mark');
  app.dispose();
});
