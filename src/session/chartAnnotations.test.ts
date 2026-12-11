import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { serializeLog } from '../log/index.js';
import { openOrderedHistory, actSentence } from './index.js';
import { clearAllAction } from './clearAll.js';
import type { InteractionSession } from './session.js';

const fresh = () => buildDashboard(makeDashboardDef()).createSession();
const cause = { requestedBy: 'user', computedBy: 'user', intent: 'choose category' } as const;

async function observed(s: InteractionSession) {
  const { activeSelections, views } = await s.overview({ rowCounts: true });
  const counts = await Promise.all(views.map(async view => {
    const result = await s.viewQuery({ viewId: view.viewId, limit: 1 });
    if (!result.ok) throw new Error(result.rejected);
    return [view.viewId, result.count, view.rowCount];
  }));
  return { activeSelections, counts };
}

describe('recorded chart findings', () => {
  it('retains the actor, label and original add id across seek and cold replay', async () => {
    const history = openOrderedHistory(fresh(), { stream: 'chart', generation: 'one', dataRevision: 'rows' });
    const s = history.session, port = vizAsTools(s, { annotations: true });
    const finding = { kind: 'line', label: 'Review threshold', field: 'price', axis: 'x', at: 61 } as const;
    expect(await port.call('viz.annotate', { viewId: 'scatter', finding })).toMatchObject({ ok: true });
    const id = s.log.records.at(-1)!.id;
    expect(actSentence(history.at(history.length - 1)!)).toContain('agent: marked');
    const remove = { kind: 'remove', id } as const;
    expect(await port.call('viz.annotate', { viewId: 'bar', finding: remove })).toMatchObject({ ok: false });
    expect(await port.call('viz.annotate', { viewId: 'scatter', finding: remove })).toMatchObject({ ok: true });
    expect(actSentence(history.at(history.length - 1)!)).toContain('removed finding');
    const wire = serializeLog(s.log.records);
    const restored = fresh();
    expect(await restored.replay(wire)).toMatchObject({ ok: true });
    const active = async () => (await restored.overview()).views.find(v => v.viewId === 'scatter')!.annotations;
    expect(await active()).toBeUndefined();
    expect(restored.seek(id)).toMatchObject({ ok: true });
    expect(await active()).toEqual([{ ...finding, id, actor: 'agent' }]);
    await restored.dispatch({ verb: 'annotate', target: 'scatter', note: JSON.stringify({ chartFinding: remove }), cause });
    expect(await active()).toHaveLength(1);
    expect((await restored.overview()).activeSelections).toEqual([]);
  });

  it('refuses missing rows and values with real suggestions and records no invented target', async () => {
    const s = fresh(), port = vizAsTools(s, { annotations: true });
    const ask = (finding: unknown, viewId = 'bar') => port.call('viz.annotate', { viewId, finding });
    const mark = { kind: 'marks', label: 'Group', field: 'category', value: 'Formul' };
    expect(JSON.stringify(await ask(mark))).toContain('Formal');
    expect(JSON.stringify(await ask({ ...mark, value: 'Formal', field: 'categary' }))).toContain('category');
    const page = await s.viewQuery({ viewId: 'bar', limit: 2 });
    if (!page.ok) throw Error(page.rejected);
    expect(JSON.stringify(await ask({ kind: 'marks', label: 'Order', rowIds: [page.rowIds[0] + 'x'] }))).toContain(page.rowIds[0]);
    expect(await ask(mark, 'baar')).toMatchObject({ ok: false });
    expect(await ask({ ...mark, label: 'x'.repeat(81) })).toMatchObject({ ok: false });
    expect(await ask({ kind: 'band', label: 'Window', axis: 'x', field: 'price', from: -1, to: 300 })).toMatchObject({ ok: false });
    expect(s.log.records).toHaveLength(0);
    expect(await ask({ kind: 'marks', label: '😀'.repeat(80), rowIds: page.rowIds })).toMatchObject({ ok: true });
    expect(await ask({ kind: 'band', label: 'Categories', axis: 'x', field: 'category', from: 'Casual', to: 'Formal' })).toMatchObject({ ok: true });
    expect(await vizAsTools(s, { annotations: true, as: 'user' }).call('viz.annotate', { viewId: 'bar', finding: { ...mark, value: 'Formal' } })).toMatchObject({ ok: false });
    expect(await vizAsTools(s).call('viz.annotate', { viewId: 'bar', finding: mark })).toMatchObject({ ok: false });
  });
  it('preserves row counts and selections after every add and removal, and keeps findings through clear all', async () => {
    const s = fresh(), twin = fresh();
    for (const session of [s, twin]) await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
    const tools = vizAsTools(s, { annotations: true });
    const finding = { kind: 'marks', field: 'category', value: 'Formal', label: 'Formal orders' };
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      expect(await tools.call('viz.annotate', { viewId: 'bar', finding })).toMatchObject({ ok: true });
      ids.push(s.log.records.at(-1)!.id);
      expect(await observed(s)).toEqual(await observed(twin));
    }
    for (const session of [s, twin]) await session.dispatch(clearAllAction(cause));
    const active = async () => (await s.overview()).views.find(v => v.viewId === 'bar')!.annotations;
    expect((await active())?.map(a => [a.id, a.actor])).toEqual(ids.map(id => [id, 'agent']));
    await s.dispatch({ verb: 'annotate', target: 'bar', note: 'Remove finding', finding: { kind: 'remove', id: ids[1]! }, cause }, { as: 'user' });
    expect((await active())?.map(a => a.id)).toEqual([ids[0], ids[2], ids[3]]);
    expect(s.log.records.at(-1)!.cause.requestedBy).toBe('user');
    expect(await observed(s)).toEqual(await observed(twin));
  });
});
