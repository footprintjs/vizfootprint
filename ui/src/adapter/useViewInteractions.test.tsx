// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createDashboardHover, createSessionView, sessionSource, useViewInteractions } from '../index.js';
import { linkedDef, SALES } from '../../../src/session/rowCount.fixture.js';

afterEach(cleanup);

async function start() {
  const session = buildDashboard(linkedDef()).createSession();
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const hover = createDashboardHover();
  const { result, unmount } = renderHook(() => ({
    a: useViewInteractions(store, 'A', { hover }),
    b: useViewInteractions(store, 'B', { hover }),
    c: useViewInteractions(store, 'C'),
    d: useViewInteractions(store, 'D'),
    e: useViewInteractions(store, 'E', { resolve: 'union' }),
    absent: useViewInteractions(store, 'unknown', { hover }),
  }));
  return { session, store, hover, result, close: () => { unmount(); store.dispose(); } };
}

it('shares a preview on the same table, preserving the other actor and the selection predicates', async () => {
  const { session, hover, result, close } = await start();
  const { a, b } = result.current;
  expect(result.current.absent.hover).toBeUndefined();
  expect(result.current.c.hover).toBeUndefined();
  act(() => a.hover!.say!(['r1']));
  expect(result.current.b.hover?.hovered).toEqual(new Set(['r1']));
  act(() => hover.set({ table: 'other', ids: ['r1'] }, 'agent'));
  expect(result.current.b.hover?.hovered).toBeNull();
  act(() => hover.set(null, 'agent'));
  expect(result.current.b.hover?.hovered).toEqual(new Set(['r1']));
  expect(result.current.b.keep).toBe(b.keep);
  expect(result.current.a.onEmit).toBe(a.onEmit);
  act(() => a.hover!.say!(null));
  expect(result.current.b.hover?.hovered).toBeNull();
  expect(session.log.records).toHaveLength(0);
  close();
});

it('routes one brush into a filter, a highlight, navigation and a mirror without feedback', async () => {
  const { session, result, close } = await start();
  await act(async () => {
    expect(await result.current.a.onEmit({
      encoding: { kind: 'interval', field: 'units' }, rawValue: [10, 40],
    }, 'Compare')).toMatchObject({ ok: true });
  });
  const { a, b, c, d, e } = result.current;
  const kept = SALES.filter(row => row.units >= 10 && row.units <= 40);
  expect(SALES.filter(a.keep)).toEqual(SALES);
  expect(SALES.filter(b.keep)).toEqual(kept);
  expect(SALES.filter(c.keep)).toEqual(SALES);
  expect(SALES.filter(c.bright)).toEqual(kept);
  expect(d.domain).toEqual({ field: 'units', range: [10, 40] });
  expect(e.selection.clauses.get('A')?.response).toBe('mirror');
  expect(e.selection.resolve).toBe('union');
  expect(session.log.records).toHaveLength(1);
  close();
});

it('applies each onClear rule and restores the original point on seek', async () => {
  const { session, store, result, close } = await start();
  await act(async () => {
    expect(await result.current.b.select('region', 'North')).toMatchObject({ ok: true });
  });
  const first = session.cursor()!;
  const north = SALES.filter(row => row.region === 'North');
  expect(SALES.filter(result.current.a.keep)).toEqual(SALES);
  expect(SALES.filter(result.current.c.keep)).toEqual(north);
  await act(async () => {
    expect(await result.current.b.clear()).toMatchObject({ ok: true });
  });
  expect(result.current.b.own).toBeUndefined();
  expect(SALES.filter(result.current.c.keep)).toEqual(SALES);
  expect(SALES.filter(result.current.d.keep)).toEqual(north);
  expect(SALES.filter(result.current.e.keep)).toEqual([]);
  await act(async () => { await store.seek(first); });
  expect(result.current.b.own?.value).toBe('North');
  expect(SALES.filter(result.current.e.keep)).toEqual(north);
  expect(session.log.records).toHaveLength(2);
  close();
});

it('keeps the same state and refuses every entry to a read-only chart', async () => {
  const { session, store, close } = await start();
  const { result, unmount } = renderHook(() => useViewInteractions(store, 'A', {readOnly:true}));
  const lock = result.current;
  expect(lock.chart).not.toHaveProperty('onEmit');
  expect(lock.byKey('id').single.onSelect).toBeUndefined();
  expect(lock.byKey('id').multiple.onPick).toBeUndefined();
  expect(await lock.onEmit({encoding:{kind:'match',field:'id'},rawValue:{values:['r1']}})).toMatchObject({ok:false});
  expect(await lock.clear()).toMatchObject({ok:false});
  expect(await lock.select('id','r1')).toMatchObject({ok:false});
  expect(session.log.records).toHaveLength(0);
  unmount();
  close();
});

it('binds single and multi-key controls to one accepted match per operation, including seek', async () => {
  const { session, result, store, close } = await start();
  const read = () => result.current.a.byKey('id');
  expect(read().single.selectedKey).toBeNull();
  await act(async () => {await read().single.onSelect!('r1');});
  expect(read().single.selectedKey).toBe('r1');
  expect(read().multiple.selected).toEqual(['r1']);
  const first = session.cursor()!;
  await act(async () => {await read().multiple.onPick!(['r1','r2']);});
  expect(read().single.selectedKey).toBeNull();
  expect(read().multiple.selected).toEqual(['r1','r2']);
  await act(async () => {await read().multiple.onPick!([]);});
  expect(read().multiple.selected).toEqual([]);
  await act(async () => {await read().single.onSelect!(2);});
  expect(read().single.selectedKey).toBe(2);
  expect(read().multiple.selected).toEqual([]);
  await act(async () => {await read().single.onSelect!(null);});
  await act(async () => {await store.seek(first);});
  expect(read().single.selectedKey).toBe('r1');
  expect(session.log.records).toHaveLength(5);
  close();
});
