// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { createSessionView, pollingSource, type RawPollState } from '../sessionView.js';
import { RAW } from '../sessionView.coverage.helpers.js';

describe('createSessionView — paths actions over a POLL source (the BR-3 endpoint contract)', () => {
  function fakeFetch(compareResponse?: unknown, compareOk = true) {
    const calls: { url: string; body?: unknown }[] = [];
    const impl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (!init || init.method !== 'POST') return { ok: true, json: async () => RAW } as unknown as Response;
      if (url.endsWith('/compare')) return { ok: compareOk, status: compareOk ? 200 : 500, json: async () => compareResponse } as unknown as Response;
      return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
    });
    return { impl: impl as unknown as typeof fetch, calls };
  }

  it('switch/rename/new all POST to the ONE paths endpoint with a discriminated action body', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.switchPath('premium');
    await view.renamePath('premium', 'premium-end');
    await view.newPathAt('1', 'named');
    await view.newPathAt('1'); // name omitted → key absent from the JSON body
    const posts = calls.filter((c) => c.url === '/api/paths').map((c) => c.body);
    expect(posts).toEqual([
      { action: 'switch', name: 'premium' },
      { action: 'rename', from: 'premium', to: 'premium-end' },
      { action: 'new', commitId: '1', name: 'named' },
      { action: 'new', commitId: '1' },
    ]);
    view.dispose();
  });

  it('bringOver and undo POST { commitId } to their OWN endpoints', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.bringOver('2');
    await view.undo('3');
    expect(calls.find((c) => c.url === '/api/bring-over')?.body).toEqual({ commitId: '2' });
    expect(calls.find((c) => c.url === '/api/undo')?.body).toEqual({ commitId: '3' });
    view.dispose();
  });

  it('compare POSTs { a, b } and normalizes the CompareResult JSON the endpoint returns', async () => {
    const { impl, calls } = fakeFetch({
      ok: true,
      a: { ref: 'main', tip: '3', rows: 10 },
      b: { ref: 'premium', tip: '5', rows: 4 },
      ancestor: '1',
      changed: [],
      onlyA: [],
      onlyB: [{ key: 'selection|scatter', value: { kind: 'selection', viewId: 'scatter', clause: { kind: 'interval', field: 'price', value: [120, 220] }, commitId: '5' } }],
    });
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    const diff = await view.compare('main', 'premium');
    expect(calls.find((c) => c.url === '/api/compare')?.body).toEqual({ a: 'main', b: 'premium' });
    expect(diff.ok).toBe(true);
    if (diff.ok) {
      expect(diff.onlyB[0]).toEqual({ key: 'selection|scatter', kind: 'selection', label: 'scatter', detail: 'price 120 – 220' });
    }
    view.dispose();
  });

  it('compare surfaces an honest reason when the endpoint answers not-ok or is unreachable', async () => {
    const { impl } = fakeFetch(undefined, false);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    expect(await view.compare('a', 'b')).toEqual({ ok: false, reason: 'the compare endpoint answered 500' });
    view.dispose();

    const throwing = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') throw new Error('network down');
      return { ok: true, json: async () => RAW } as unknown as Response;
    });
    const view2 = createSessionView(pollingSource({ fetchImpl: throwing as unknown as typeof fetch }));
    await view2.refresh();
    expect(await view2.compare('a', 'b')).toEqual({ ok: false, reason: 'could not reach the compare endpoint' });
    view2.dispose();
  });

  it('paths state + BR-1 cause tags ride /api/state into the snapshot', async () => {
    const bookmarked: RawPollState = {
      ...RAW,
      records: [
        ...RAW.records,
        { id: '4', parent: '3', viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'user', replayedFrom: '2', conflicts: ['3'] } },
        { id: '5', parent: '4', viewId: 'scatter', kind: 'interval', field: 'price', value: null, cause: { requestedBy: 'user', revertOf: '3' } },
      ],
      paths: {
        current: null,
        detachedAt: '1',
        list: [{ name: 'main', tip: '3', steps: 2, lastTs: 2, active: false }],
        events: [{ type: 'create', name: 'main', at: '1', auto: true, ts: 0 }],
      },
    };
    const impl = vi.fn(async () => ({ ok: true, json: async () => bookmarked }) as unknown as Response);
    const view = createSessionView(pollingSource({ fetchImpl: impl as unknown as typeof fetch }));
    await view.refresh();
    const s = view.getState();
    expect(s.paths.current).toBeNull();
    expect(s.paths.detachedAt).toBe('1');
    expect(s.paths.list[0]).toMatchObject({ name: 'main', tip: '3' });
    expect(s.paths.events[0]).toMatchObject({ type: 'create', auto: true });
    expect(s.commits.find((c) => c.id === '4')).toMatchObject({ replayedFrom: '2', conflicts: ['3'] });
    expect(s.commits.find((c) => c.id === '5')).toMatchObject({ revertOf: '3' });
    view.dispose();
  });

  it('a pre-BR-1 payload (no paths at all) maps to the honest empty surface', async () => {
    const { impl } = fakeFetch(); // RAW has no `paths`
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    expect(view.getState().paths).toEqual({ current: null, detachedAt: null, list: [], archivedList: [], events: [] });
    view.dispose();
  });

  it('a partial paths payload falls back field by field (defensive wire mapping)', async () => {
    const impl = vi.fn(async () => ({ ok: true, json: async () => ({ ...RAW, paths: {} }) }) as unknown as Response);
    const view = createSessionView(pollingSource({ fetchImpl: impl as unknown as typeof fetch }));
    await view.refresh();
    expect(view.getState().paths).toEqual({ current: null, detachedAt: null, list: [], archivedList: [], events: [] });
    view.dispose();
  });
});
