// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import {
  createSessionView,
  sessionSource,
  pollingSource,
  mapPollState,
  type SessionLike,
  type RawPollState,
} from '../sessionView.js';
import { fakeFetch } from '../sessionView.coverage.helpers.js';

describe('RP-3 — agent-authored charts (mapCharts) flow through both sources', () => {
  it('mapPollState surfaces charts and labels a __chart__ commit "chart"', () => {
    const raw: RawPollState = {
      records: [
        { id: 'h', parent: null, viewId: 'chart:pr', kind: 'point', field: 'pValue', value: 1, cause: { requestedBy: 'agent' } },
        { id: 'spec', parent: 'h', viewId: 'chart:pr', kind: 'point', field: '__chart__', value: '{"mark":"circle"}', cause: { requestedBy: 'agent' } },
      ],
      charts: [{ chartId: 'pr', viewId: 'chart:pr', spec: { mark: 'circle' }, claim: 'price vs rating', authoredBy: 'agent', ledgerStep: 1 }],
    };
    const s = mapPollState(raw);
    expect(s.commits.find((c) => c.id === 'spec')!.label).toBe('chart');
    expect(s.charts).toEqual([{ chartId: 'pr', viewId: 'chart:pr', spec: { mark: 'circle' }, claim: 'price vs rating', authoredBy: 'agent', ledgerStep: 1 }]);
  });

  it('mapSession reads session.charts() when present (the optional-call present branch)', async () => {
    const session = {
      commits: () => [],
      overview: () =>
        ({
          defaultTable: 'data',
          views: [],
          activeSelections: [],
          analyses: [],
          fdr: { procedure: 'LORD++', alpha: 0.05, tests: 1, discoveries: 0, wealth: 0.02, ledger: [] },
          columns: {},
          gaps: 0,
          currentView: null,
          engines: {},
          time: { cursor: null, head: null, branches: 0, bookmarks: 0, cursorTests: 0, viewingPast: false },
          paths: { current: null, detachedAt: null, list: [], events: [] },
        }) as unknown as ReturnType<SessionLike['overview']>,
      gaps: () => [],
      branches: () => [],
      bookmarkViews: () => [],
      // a session holding no pictures: the doors exist and refuse in words (never a silent empty)
      saved: () => [],
      saveSelection: (name: string) => ({ ok: false as const, rejected: `nothing is selected to save as "${name}"` }),
      renameSaved: (from: string) => ({ ok: false as const, rejected: `no saved selection "${from}" — the saved ones are none` }),
      applySaved: (name: string) => ({ ok: false as const, rejected: `no saved selection "${name}" — the saved ones are none` }),
      seek: (id: string) => ({ ok: true, cursor: id }) as unknown as ReturnType<SessionLike['seek']>,
      dispatch: () => ({ ok: true, verb: 'analyze', intent: 'x' }) as unknown as ReturnType<SessionLike['dispatch']>,
      switchPath: (name: string) => ({ ok: true, name, cursor: 'x' }) as unknown as ReturnType<SessionLike['switchPath']>,
      renamePath: (_f: string, to: string) => ({ ok: true, name: to }) as unknown as ReturnType<SessionLike['renamePath']>,
      newPathAt: (id: string) => ({ ok: true, name: 'a', cursor: id }) as unknown as ReturnType<SessionLike['newPathAt']>,
      compare: () => ({ ok: false, gap: { code: 'guard-failed', op: 'compare', detail: 'n' } }) as unknown as ReturnType<SessionLike['compare']>,
      bringOver: () => ({ ok: false, gap: { code: 'guard-failed', op: 'bringOver', detail: 'n' } }) as unknown as ReturnType<SessionLike['bringOver']>,
      undo: () => ({ ok: false, gap: { code: 'guard-failed', op: 'undo', detail: 'n' } }) as unknown as ReturnType<SessionLike['undo']>,
      paths: () => [],
      archivePath: () => ({ ok: false }),
      restorePath: () => ({ ok: false }),
      discardFromHere: () => ({ ok: false }),
      adoptPath: () => ({ ok: false }),
      charts: () => [{ chartId: 'pr', viewId: 'chart:pr', spec: { mark: 'circle' }, claim: 'c', authoredBy: 'agent' as const, ledgerStep: 1 }],
    };
    const view = createSessionView(sessionSource(session));
    await view.refresh();
    expect(view.getState().charts).toHaveLength(1);
    expect(view.getState().charts[0]!.chartId).toBe('pr');
    view.dispose();
  });
});

describe('P0 seams — absence on the column facet, bookmark labels, poll guards', () => {
  it('mapPollState carries a declared absence vocabulary onto the ColumnView, and only there', () => {
    const raw = {
      records: [],
      defaultTable: 'data',
      columns: { data: [{ field: 'state', type: 'string', absence: ['present', 'unknown'] }, { field: 'n', type: 'number' }] },
    } as unknown as Parameters<typeof mapPollState>[0];
    const cols = mapPollState(raw).columns['data']!;
    expect(cols.find((c) => c.field === 'state')).toEqual({ field: 'state', type: 'string', absence: ['present', 'unknown'] });
    expect(cols.find((c) => c.field === 'n')).toEqual({ field: 'n', type: 'number' });
  });

  it('mapPollState carries a declared label and unit onto the ColumnView verbatim, and leaves off one that is not a string', () => {
    const raw = {
      records: [],
      defaultTable: 'data',
      columns: { data: [{ field: 'm', type: 'number', label: 'Mass', unit: 'kg' }, { field: 'n', type: 'number', label: 7, unit: null }] },
    } as unknown as Parameters<typeof mapPollState>[0];
    const cols = mapPollState(raw).columns['data']!;
    expect(cols).toEqual([{ field: 'm', type: 'number', label: 'Mass', unit: 'kg' }, { field: 'n', type: 'number' }]);
  });

  it('a bookmark commit is labelled "bookmark", not its wire field', () => {
    const raw = {
      records: [{ id: 'b0', parent: null, viewId: 'bookmark:0', kind: 'point', field: '__bookmark__', value: 'after cleanup', cause: { requestedBy: 'user', computedBy: 'user' } }],
      defaultTable: 'data',
    } as unknown as Parameters<typeof mapPollState>[0];
    expect(mapPollState(raw).commits[0]!.label).toBe('bookmark');
  });

  it('a stale (out-of-order) poll never overwrites a newer one, and an unchanged poll does not re-notify', async () => {
    const same = { records: [], defaultTable: 'data', cursor: null, head: null };
    let calls = 0;
    const impl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
      calls += 1;
      const n = calls;
      // createSessionView fires poll 1 itself; poll 2 is the warm-up below. Poll 3 is
      // slow — it answers AFTER poll 4 has already landed.
      if (n === 3) await new Promise((r) => setTimeout(r, 25));
      const cursor = n === 3 ? 'stale' : n === 4 ? 'newest' : null;
      return { ok: true, json: async () => ({ ...same, cursor }) } as unknown as Response;
    });
    const view = createSessionView(pollingSource({ fetchImpl: impl as unknown as typeof fetch }), { refreshOnAction: false });
    await view.refresh(); // poll 2 (warm-up; poll 1 was the constructor's own)
    const slow = view.refresh(); // poll 3 (slow)
    await view.refresh(); // poll 4 lands first
    expect(view.getState().cursor).toBe('newest');
    await slow; // poll 2 arrives late — ignored
    expect(view.getState().cursor).toBe('newest');

    // unchanged bytes ⇒ no notification
    let notified = 0;
    const off = view.subscribe(() => {
      notified += 1;
    });
    await view.refresh(); // poll 5: cursor null — a change from 'newest' ⇒ notifies once
    await view.refresh(); // poll 6: identical to poll 5 ⇒ skipped
    expect(notified).toBe(1);
    off();
    view.dispose();
  });
});

describe('P0 — a bookmark names its parent: the `at` position rides the wire when present', () => {
  it('mapPollState carries `at` when the wire has it and omits it when it does not (older wires name themselves)', () => {
    const raw = {
      records: [],
      defaultTable: 'data',
      bookmarks: [
        { label: 'named', commitId: 'b1', at: 'c1', ts: 1, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' },
        { label: 'old-wire', commitId: 'b0', ts: 0, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' },
      ],
    } as unknown as Parameters<typeof mapPollState>[0];
    const cps = mapPollState(raw).bookmarks;
    expect(cps[0]).toEqual({ label: 'named', commitId: 'b1', at: 'c1', ts: 1, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' });
    expect(cps[1]).toEqual({ label: 'old-wire', commitId: 'b0', ts: 0, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' });
  });
});

describe('createSessionView — reencodeSet (the encoding plane\'s binding set)', () => {
  it('posts ONE dispatch with bindings, with the given intent word or a spelled-out one', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }), { refreshOnAction: false });
    await view.refresh();
    await view.reencodeSet('scatter', { x: 'rating', y: 'price' }, 'swap axes');
    await view.reencodeSet('scatter', { x: 'price' });
    const posts = calls.filter((c) => c.url === '/api/dispatch');
    expect(posts).toHaveLength(2);
    const bodies = posts.map((p) => p.body as { verb: string; viewId: string; bindings: Record<string, string>; intent: string });
    expect(bodies[0]).toMatchObject({ verb: 'reencode', viewId: 'scatter', bindings: { x: 'rating', y: 'price' }, intent: 'swap axes' });
    expect(bodies[1]!.intent).toBe('reencode scatter x → price');
    view.dispose();
  });
});

describe('mapPollState — the encoding plane on the wire', () => {
  it('labels a binding-set commit, keeps well-formed fits/rules/policy, and drops anything malformed without inventing', () => {
    const raw: RawPollState = {
      records: [{ id: 'set', parent: null, viewId: 'encoding:scatter', kind: 'point', field: '*', value: { x: 'rating', y: 'price' }, cause: { requestedBy: 'user' } }],
      views: [
        {
          viewId: 'scatter',
          actor: 'user',
          encodings: { x: 'rating' },
          fits: {
            x: [{ field: 'price', ok: true }, { field: 'category', ok: false, because: 'no' }, { field: 'bad', ok: 'yes' }, 7, { field: 'nb', ok: false, because: 3 }],
            y: 'not a list',
          },
        },
        { viewId: 'bar', actor: 'user', fits: 'nope' },
      ] as unknown as RawPollState['views'],
      rules: [{ id: 'r1', builtIn: true, sentence: 'one' }, { id: 'r2', sentence: 'two' }, { sentence: 'no id' }, null],
      encodingPolicy: { onInvalid: 'refuse', ruleScope: 'view' },
      cursor: 'set',
      head: 'set',
    } as unknown as RawPollState;
    const state = mapPollState(raw);
    expect(state.commits[0]!.label).toBe('reencode scatter (several channels)');
    const scatter = state.views.find((v) => v.viewId === 'scatter')!;
    expect(scatter.fits).toEqual({ x: [{ field: 'price', ok: true }, { field: 'category', ok: false, because: 'no' }, { field: 'nb', ok: false }] });
    expect(state.views.find((v) => v.viewId === 'bar')!.fits).toEqual({});
    expect(state.rules).toEqual([
      { id: 'r1', builtIn: true, sentence: 'one' },
      { id: 'r2', builtIn: false, sentence: 'two' },
    ]);
    expect(state.encodingPolicy).toEqual({ onInvalid: 'refuse', ruleScope: 'view' });
    // malformed policy / absent rules → absent, never guessed
    const bare = mapPollState({ ...raw, rules: 'x', encodingPolicy: { onInvalid: 'refuse', ruleScope: 'page' } } as unknown as RawPollState);
    expect(bare.rules).toBeUndefined();
    expect(bare.encodingPolicy).toBeUndefined();
  });
});

describe('mapPollState — encoding links on the wire', () => {
  it('keeps a well-formed effective block and the flat map; drops malformed parts, never invents', () => {
    const raw = {
      records: [],
      views: [
        { viewId: 'bar', actor: 'user', effective: { bindings: { x: 'k', color: 'z', bad: 1 }, followed: { color: { edge: 'a:encoding→bar', from: 'a', sourceChannel: 'color' }, nope: { edge: 1 } }, refused: { x: { edge: 'a:encoding→bar', field: 'v', sentence: 'no' }, junk: 'x' } } },
        { viewId: 'a', actor: 'user', effective: 'nope' },
      ],
      effectiveEncodings: { bar: { x: 'k', color: 'z', n: 2 }, junk: 3 },
      cursor: null,
      head: null,
    } as unknown as RawPollState;
    const state = mapPollState(raw);
    expect(state.views.find((v) => v.viewId === 'bar')!.effective).toEqual({
      bindings: { x: 'k', color: 'z' },
      followed: { color: { edge: 'a:encoding→bar', from: 'a', sourceChannel: 'color' } },
      refused: { x: { edge: 'a:encoding→bar', field: 'v', sentence: 'no' } },
    });
    expect(state.views.find((v) => v.viewId === 'a')!.effective).toBeUndefined();
    expect(state.effectiveEncodings).toEqual({ bar: { x: 'k', color: 'z' } });
    expect(mapPollState({ ...raw, effectiveEncodings: 'x' } as unknown as RawPollState).effectiveEncodings).toBeUndefined();
    // a block missing followed/refused still maps; a block missing bindings maps to none
    const bare = mapPollState({ ...raw, views: [{ viewId: 'bar', actor: 'user', effective: { bindings: { x: 'k' } } }, { viewId: 'c', actor: 'user', effective: { followed: {} } }] } as unknown as RawPollState);
    expect(bare.views[0]!.effective).toEqual({ bindings: { x: 'k' }, followed: {}, refused: {} });
    expect(bare.views[1]!.effective).toEqual({ bindings: {}, followed: {}, refused: {} });
  });
});

describe('createSessionView — link with channel pairs (an encoding edge)', () => {
  it('posts the pairs with the edit', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }), { refreshOnAction: false });
    await view.refresh();
    await view.link({ source: 'weeks', kind: 'encoding', target: 'trend', response: 'follow', channels: [{ from: 'color', to: 'color' }] });
    const post = calls.find((c) => c.url === '/api/dispatch')!;
    expect(post.body).toMatchObject({ verb: 'link', kind: 'encoding', response: 'follow', channels: [{ from: 'color', to: 'color' }] });
    view.dispose();
  });
});
