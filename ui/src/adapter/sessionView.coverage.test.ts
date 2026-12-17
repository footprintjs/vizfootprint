// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import {
  createSessionView,
  sessionSource,
  pollingSource,
  mapPollState,
  type SessionLike,
  type RawPollState,
} from './sessionView.js';
import { emptyState } from './types.js';
import { fakeServer, fakeFetch } from './sessionView.coverage.helpers.js';

describe('mapPollState — edge branches the happy-path fixture never exercises', () => {
  const EDGE_RAW: RawPollState = {
    records: [
      { id: 'root', parent: null, viewId: 'analysis-view', kind: 'point', field: '__analysis__', value: 'corr', cause: { requestedBy: 'agent' } },
      { id: 'test', parent: 'root', viewId: 'analysis-view', kind: 'point', field: 'pValue', value: 0.01, cause: { requestedBy: 'agent' } },
      { id: 'note', parent: 'test', viewId: 'analysis-view', kind: 'point', field: '__annotation__', value: 'looks real', cause: { requestedBy: 'user' } },
      // no `cause` at all — actor must fall back to 'system'
      { id: 'anon', parent: 'note', viewId: 'analysis-view', kind: 'point', field: 'category', value: 'Formal' },
    ],
    views: [
      // full-featured view: nonempty encodings feeds the derived top-level map (true arm)
      { viewId: 'scatter', actor: 'user', label: 'Price', selectionKinds: ['interval'], canProbe: true, mounted: true, encodings: { x: 'price' }, columns: [{ field: 'price', type: 'number' }] },
      // minimal view: every optional field OMITTED — exercises every `?? default`
      { viewId: 'bare', actor: 'agent' },
    ],
    // no top-level `encodings` — forces the encodingsFromViews() derivation
    // no `cursor` / `head` — forces the `?? null` fallbacks
  };
  const s = mapPollState(EDGE_RAW);

  it('commitLabel gives the three special-cased fields their friendly label, else the words for what was chosen', () => {
    expect(s.commits.find((c) => c.id === 'root')!.label).toBe('analysis');
    expect(s.commits.find((c) => c.id === 'test')!.label).toBe('test');
    expect(s.commits.find((c) => c.id === 'note')!.label).toBe('note');
    expect(s.commits.find((c) => c.id === 'anon')!.label).toBe('category = Formal');
  });

  it('a label stays short whatever a cell holds, and a cut never leaves half a character', () => {
    const labelOf = (value: string) =>
      mapPollState({ ...EDGE_RAW, records: [{ id: 's1', parent: null, viewId: 'table', kind: 'point', field: 'note', value, cause: { requestedBy: 'user' } }] }).commits[0]!.label;
    expect(labelOf('x'.repeat(60))).toBe(`note = ${'x'.repeat(60)}`);
    expect(labelOf('x'.repeat(5000))).toBe(`note = ${'x'.repeat(59)}…`);
    expect(labelOf('😀'.repeat(60))).toBe(`note = ${'😀'.repeat(60)}`); // 120 units, 60 characters: whole
    expect(labelOf('😀'.repeat(61))).toBe(`note = ${'😀'.repeat(59)}…`);
    expect(labelOf('two\r\n\r\n\tlines  of it')).toBe('note = two lines of it'); // a label is one line
    expect(labelOf(`a${' '.repeat(118)}😀 b`)).toBe('note = a 😀 b'); // long as written, short as read
  });

  it('a commit with no `cause` at all falls back to actor "system"', () => {
    expect(s.commits.find((c) => c.id === 'anon')!.actor).toBe('system');
  });

  it('mapViews defaults every optional field the source omits', () => {
    const bare = s.views.find((v) => v.viewId === 'bare')!;
    expect(bare.selectionKinds).toEqual([]);
    expect(bare.canProbe).toBe(true);
    expect(bare.mounted).toBe(true);
    expect(bare.encoding).toEqual({});
    expect('columns' in bare).toBe(false); // no per-view copy of the table's column list
  });

  it('encodingsFromViews lists only views with a NONEMPTY encoding fold', () => {
    expect(s.encodings['scatter']).toEqual({ x: 'price' });
    expect(s.encodings).not.toHaveProperty('bare');
  });

  it('missing cursor/head fall back to null, and activePathIds is empty with no head', () => {
    expect(s.cursor).toBeNull();
    expect(s.head).toBeNull();
    expect(s.activePathIds).toEqual([]);
  });
});

describe('createSessionView — in-process session edge branches', () => {
  function fakeSessionNoCauseNoEncodings(): SessionLike {
    return {
      commits: () => [
        // no `cause` -> actor falls back to 'system' on the SESSION path too
        { id: 'r1', parent: null, viewId: 'scatter', kind: 'point', field: 'category', value: 'A' } as unknown as ReturnType<SessionLike['commits']>[number],
      ],
      overview: () =>
        ({
          defaultTable: 'data',
          views: [{ viewId: 'scatter', actor: 'user', encodings: { x: 'price' }, columns: [] }],
          activeSelections: [],
          analyses: [],
          fdr: { procedure: 'LORD++', alpha: 0.05, tests: 0, discoveries: 0, wealth: 0, ledger: [] },
          columns: {},
          // `encodings` intentionally OMITTED -> derives from views[].encodings
          gaps: 0,
          currentView: null,
          engines: {},
          time: { cursor: null, head: null, branches: 0, bookmarks: 0, cursorTests: 0, viewingPast: false },
        }) as unknown as ReturnType<SessionLike['overview']>,
      gaps: () => [],
      branches: () => [],
      bookmarkViews: () => [{ id: 'b1', label: 'start', commitId: 'r1', at: 'r1', ts: 1, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' }], // exercises the bookmarks.map body — `at` IS the bookmarked commit, the same id as `commitId`
      // a session holding no pictures: the WRITE doors exist and refuse in words (never a silent empty).
      // Reading is not here: `overview.saved` serves the store (adapter README, Law 1).
      saveSelection: (name: string) => ({ ok: false as const, rejected: `nothing is selected to save as "${name}"` }),
      renameSaved: (from: string) => ({ ok: false as const, rejected: `no saved selection "${from}" — the saved ones are none` }),
      applySaved: (name: string) => ({ ok: false as const, rejected: `no saved selection "${name}" — the saved ones are none` }),
      seek: (commitId: string) => ({ ok: true, cursor: commitId }) as unknown as ReturnType<SessionLike['seek']>,
      dispatch: () => ({ ok: true, verb: 'analyze', intent: 'x' }) as unknown as ReturnType<SessionLike['dispatch']>,
      switchPath: (name: string) => ({ ok: true, name, cursor: 'r1' }) as unknown as ReturnType<SessionLike['switchPath']>,
      renamePath: (_from: string, to: string) => ({ ok: true, name: to }) as unknown as ReturnType<SessionLike['renamePath']>,
      newPathAt: (commitId: string) => ({ ok: true, name: 'auto', cursor: commitId }) as unknown as ReturnType<SessionLike['newPathAt']>,
      compare: () => ({ ok: false, gap: { code: 'guard-failed', op: 'compare', detail: 'nope' } }) as unknown as ReturnType<SessionLike['compare']>,
      bringOver: () => ({ ok: false, gap: { code: 'guard-failed', op: 'bringOver', detail: 'nope' } }) as unknown as ReturnType<SessionLike['bringOver']>,
      undo: () => ({ ok: false, gap: { code: 'guard-failed', op: 'undo', detail: 'nope' } }) as unknown as ReturnType<SessionLike['undo']>,
      paths: () => [],
      archivePath: () => ({ ok: false }),
      restorePath: () => ({ ok: false }),
      discardFromHere: () => ({ ok: false }),
      adoptPath: () => ({ ok: false }),
    };
  }

  it('a record with no `cause`, a bookmarks() list, and missing overview.encodings all fall back correctly', async () => {
    const session = fakeSessionNoCauseNoEncodings();
    const view = createSessionView(sessionSource(session));
    await view.refresh();
    const s = view.getState();
    expect(s.commits[0]!.actor).toBe('system');
    expect(s.encodings['scatter']).toEqual({ x: 'price' });
    expect(s.bookmarks[0]!.label).toBe('start');
    // no `paths` on this overview at all → the honest empty surface (defensive arm)
    expect(s.paths).toEqual({ current: null, detachedAt: null, list: [], archivedList: [], events: [] });
    view.dispose();
  });

  it('a rejected session compare maps to { ok:false } with the gap detail as the reason', async () => {
    const session = fakeSessionNoCauseNoEncodings();
    const view = createSessionView(sessionSource(session));
    await view.refresh();
    expect(await view.compare('a', 'b')).toEqual({ ok: false, reason: 'nope' });
    view.dispose();
  });
});

describe('createSessionView — subscribe/unsubscribe symmetry', () => {
  it('the returned unsubscribe actually removes the listener', async () => {
    const { impl } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    let calls = 0;
    const unsub = view.subscribe(() => {
      calls++;
    });
    unsub();
    await view.refresh(); // would notify — but the listener was removed
    expect(calls).toBe(0);
    view.dispose();
  });
});

describe('createSessionView — refreshOnAction:false', () => {
  it('skips the automatic re-fetch after an action, but the action itself still fires', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }), { refreshOnAction: false });
    await view.refresh();
    const getsBefore = calls.filter((c) => c.url === '/api/state').length;
    await view.reencode('scatter', 'x', 'price');
    const getsAfter = calls.filter((c) => c.url === '/api/state').length;
    expect(getsAfter).toBe(getsBefore); // no extra GET
    expect(calls.filter((c) => c.url === '/api/dispatch')).toHaveLength(1); // the POST still went out
    view.dispose();
  });
});

describe('createSessionView — poll-source error arms', () => {
  it('keeps the last good snapshot when the state endpoint responds not-ok', async () => {
    const impl = vi.fn(async () => ({ ok: false, json: async () => ({}) }) as unknown as Response);
    const view = createSessionView(pollingSource({ fetchImpl: impl as unknown as typeof fetch }));
    await view.refresh();
    expect(view.getState()).toEqual(emptyState());
    view.dispose();
  });

  it('swallows a network failure and keeps the last good snapshot', async () => {
    const impl = vi.fn(async () => {
      throw new Error('network down');
    });
    const view = createSessionView(pollingSource({ fetchImpl: impl as unknown as typeof fetch }));
    await view.refresh();
    expect(view.getState()).toEqual(emptyState());
    view.dispose();
  });
});

describe('createSessionView — analyze()', () => {
  it('dispatches with the given intent, or a default synthesized from the analysisId', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.analyze('correlation', 'check it');
    await view.analyze('correlation');
    const posts = calls.filter((c) => c.url === '/api/dispatch');
    expect(posts[0]!.body).toMatchObject({ verb: 'analyze', analysisId: 'correlation', intent: 'check it' });
    expect(posts[1]!.body).toMatchObject({ verb: 'analyze', analysisId: 'correlation', intent: 'analyze correlation' });
    view.dispose();
  });
});

describe('createSessionView — stepBack/stepForward/returnToNow at the tree edges', () => {
  const NAV_RAW: RawPollState = {
    records: [
      { id: 'root', parent: null, viewId: 'scatter', kind: 'point', field: 'category', value: 'A', cause: { requestedBy: 'user' } },
      { id: 'mid', parent: 'root', viewId: 'scatter', kind: 'point', field: 'category', value: 'B', cause: { requestedBy: 'user' } },
      { id: 'leaf', parent: 'mid', viewId: 'scatter', kind: 'point', field: 'category', value: 'C', cause: { requestedBy: 'user' } },
    ],
    cursor: 'mid',
    head: 'leaf',
  };

  it('stepBack walks to the parent, then stops honestly at the root (no further seek fired)', async () => {
    const { impl, calls } = fakeServer(NAV_RAW);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    expect(view.getState().cursor).toBe('mid');

    await view.stepBack(); // mid -> root: a target exists
    expect(view.getState().cursor).toBe('root');
    expect(calls.filter((c) => c.url === '/api/seek')).toHaveLength(1);

    await view.stepBack(); // root has no parent: stepBackTarget is null, no-op
    expect(view.getState().cursor).toBe('root');
    expect(calls.filter((c) => c.url === '/api/seek')).toHaveLength(1); // unchanged
    view.dispose();
  });

  it('stepForward is a silent no-op at the leaf head (no target -> no seek fired)', async () => {
    const { impl, calls } = fakeServer({ ...NAV_RAW, cursor: 'leaf' });
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.stepForward();
    expect(calls.filter((c) => c.url === '/api/seek')).toHaveLength(0);
    expect(view.getState().cursor).toBe('leaf');
    view.dispose();
  });

  it('returnToNow seeks to head when one is set, and is a silent no-op with no head yet', async () => {
    const { impl, calls } = fakeServer(NAV_RAW);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.returnToNow(); // head = 'leaf'
    expect(calls.find((c) => c.url === '/api/seek')?.body).toMatchObject({ commitId: 'leaf' });
    view.dispose();

    const { impl: impl2, calls: calls2 } = fakeServer({ records: NAV_RAW.records }); // no head at all
    const view2 = createSessionView(pollingSource({ fetchImpl: impl2 }));
    await view2.refresh();
    expect(view2.getState().head).toBeNull();
    await view2.returnToNow();
    expect(calls2.some((c) => c.url === '/api/seek')).toBe(false);
    view2.dispose();
  });
});

describe('createSessionView — poll-interval timer', () => {
  it('ticks its own interval, and dispose() clears it so no further ticks land', async () => {
    vi.useFakeTimers();
    try {
      const { impl, calls } = fakeFetch();
      const view = createSessionView(pollingSource({ fetchImpl: impl, intervalMs: 1000 }));
      await vi.advanceTimersByTimeAsync(0); // let the constructor's own refresh() settle
      const getsAfterConstruct = calls.filter((c) => c.url === '/api/state').length;

      await vi.advanceTimersByTimeAsync(1000); // one interval tick
      expect(calls.filter((c) => c.url === '/api/state').length).toBeGreaterThan(getsAfterConstruct);

      view.dispose();
      const getsAfterDispose = calls.filter((c) => c.url === '/api/state').length;
      await vi.advanceTimersByTimeAsync(5000); // well past several more intervals
      expect(calls.filter((c) => c.url === '/api/state').length).toBe(getsAfterDispose); // timer cleared
    } finally {
      vi.useRealTimers();
    }
  });
});
