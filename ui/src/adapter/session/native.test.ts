// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createSessionView, sessionSource, type SessionLike } from '../sessionView.js';
import type { SavedSelection } from 'vizfootprint/def';

describe('createSessionView — in-process session source', () => {
  function fakeSession(): SessionLike & { dispatched: unknown[]; pathCalls: unknown[]; savedCalls: unknown[]; savedStore: SavedSelection[] } {
    const dispatched: unknown[] = [];
    const pathCalls: unknown[] = [];
    const savedCalls: unknown[] = [];
    const savedStore: SavedSelection[] = [];
    return {
      dispatched,
      pathCalls,
      savedCalls,
      savedStore,
      commits: () => [],
      overview: () => ({
        defaultTable: 'data',
        views: [],
        activeSelections: [],
        analyses: [],
        fdr: { procedure: 'LORD++', alpha: 0.05, tests: 0, discoveries: 0, wealth: 0, ledger: [] },
        columns: { data: [{ field: 'price', type: 'number' }] },
        encodings: {},
        gaps: 0,
        currentView: null,
        engines: {},
        time: { cursor: null, head: null, branches: 0, bookmarks: 0, cursorTests: 0, viewingPast: false },
        paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip: '1', steps: 1, lastTs: 0, active: true }], events: [] },
      }) as unknown as ReturnType<SessionLike['overview']>,
      gaps: () => [],
      branches: () => [],
      bookmarkViews: () => [],
      // ── saved pictures: the store's WRITE doors (a picture is not a commit, so none of these ride `dispatch`).
      //    Reading rides `overview.saved`, not a door — adapter README, Law 1. ──
      saveSelection: (name, source, as) => {
        savedCalls.push({ op: 'save', name, source, as });
        const picture = { id: `p${savedStore.length + 1}`, name, conditions: [{ viewId: 'bar', kind: 'point' as const, field: 'category', value: 'Formal' }], by: as ?? 'user', at: '2026-01-01T00:00:00.000Z' };
        savedStore.push(picture);
        return { ok: true, saved: picture };
      },
      renameSaved: (from, to, as) => {
        savedCalls.push({ op: 'rename', from, to, as });
        const at = savedStore.findIndex((c) => c.name === from);
        if (at < 0) return { ok: false, rejected: `no saved selection "${from}"` };
        savedStore[at] = { ...savedStore[at]!, name: to };
        return { ok: true, saved: savedStore[at]! };
      },
      applySaved: (name, cause, opts) => {
        savedCalls.push({ op: 'apply', name, intent: cause.intent, mode: opts?.mode, as: opts?.as });
        return { ok: true, name, correlationId: 'k1', applied: [{ id: 'c1' }], cleared: [], refused: [{ viewId: 'gone', rejected: '"gone" is no longer on the dashboard' }] } as unknown as ReturnType<SessionLike['applySaved']>;
      },
      seek: (commitId: string) => ({ ok: true, cursor: commitId }) as ReturnType<SessionLike['seek']>,
      dispatch: (action) => {
        dispatched.push(action);
        return { ok: true, verb: action.verb, intent: 'requested' } as unknown as ReturnType<SessionLike['dispatch']>;
      },
      switchPath: (name) => {
        pathCalls.push({ op: 'switch', name });
        return { ok: true, name, cursor: '1' } as ReturnType<SessionLike['switchPath']>;
      },
      renamePath: (from, to) => {
        pathCalls.push({ op: 'rename', from, to });
        return { ok: true, name: to } as ReturnType<SessionLike['renamePath']>;
      },
      newPathAt: (commitId, name) => {
        pathCalls.push({ op: 'new', commitId, name });
        return { ok: true, name: name ?? 'auto', cursor: commitId } as ReturnType<SessionLike['newPathAt']>;
      },
      compare: (aRef, bRef) => {
        pathCalls.push({ op: 'compare', aRef, bRef });
        return {
          ok: true,
          a: { ref: aRef, tip: '1', rows: 3 },
          b: { ref: bRef, tip: '2', rows: 5 },
          ancestor: '1',
          changed: [],
          onlyA: [],
          onlyB: [],
        } as unknown as ReturnType<SessionLike['compare']>;
      },
      bringOver: (commitId, opts) => {
        pathCalls.push({ op: 'bringOver', commitId, as: opts?.as });
        return { ok: true } as unknown as ReturnType<SessionLike['bringOver']>;
      },
      undo: (commitId, opts) => {
        pathCalls.push({ op: 'undo', commitId, as: opts?.as });
        return { ok: true } as unknown as ReturnType<SessionLike['undo']>;
      },
      // ── TL-1 lifecycle: the four ACTIONS are recorded (so routing is
      // assertable); `paths` is a READ the snapshot mapper makes, not an act. ──
      paths: () => [{ name: 'dead-end', tip: '9', steps: 2, lastTs: 3, active: false, archived: true as const }],
      archivePath: (name, opts) => {
        pathCalls.push({ op: 'archive', name, as: opts?.as });
        return { ok: true, name, tip: '9', detached: false };
      },
      restorePath: (name, opts) => {
        pathCalls.push({ op: 'restore', name, as: opts?.as });
        return { ok: true, name, tip: '9' };
      },
      discardFromHere: (opts) => {
        pathCalls.push({ op: 'discard', at: opts?.at, as: opts?.as });
        return { ok: true, path: 'main', at: opts?.at ?? null, kept: 'discarded-x', keptTip: '3', steps: 1 };
      },
      adoptPath: (name, opts) => {
        pathCalls.push({ op: 'adopt', name, as: opts?.as });
        return {
          ok: true,
          path: name,
          applied: 2,
          skipped: 1,
          conflicts: ['c1'],
          steps: [{ applied: true }, { applied: true }, { applied: false, skippedReason: 'a chart is proposed, not replayed' }],
        };
      },
    };
  }

  it('describe over an in-process session answers with the session\'s own verdict — its rejection sentence when refused', async () => {
    const session = fakeSession();
    const refusing = { ...session, dispatch: (() => ({ ok: false, verb: 'describe', intent: 'requested', rejection: { code: 'guard-failed', detail: 'no words' } })) as unknown as SessionLike['dispatch'] };
    const view = createSessionView(sessionSource(refusing as unknown as SessionLike));
    await view.refresh();
    expect(await view.tryBookmark!('refused')).toEqual({ ok: false, sentence: 'no words' });
    expect(await view.describe('note:n1', 'caption', { text: '', author: { kind: 'human' } })).toEqual({ ok: false, sentence: 'no words' });
    const ok = createSessionView(sessionSource(session as unknown as SessionLike));
    await ok.refresh();
    expect(await ok.describe('note:n1', 'caption', { text: 'x', author: { kind: 'human' } })).toEqual({ ok: true });
    view.dispose();
    ok.dispose();
  });

  it('emit routes to session.dispatch as the configured principal', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.emit('scatter', { rawValue: [1, 2], encoding: { kind: 'interval', field: 'price' } }, 'brush');
    expect(session.dispatched).toHaveLength(1);
    expect(session.dispatched[0]).toMatchObject({ verb: 'filter', viewId: 'scatter', field: 'price', cause: { requestedBy: 'user' } });
    expect(view.getState().columns['data']).toBeTruthy();
    view.dispose();
  });

  it('emit(cell) routes the SELECT verb\'s cell form to session.dispatch — one action, both fields (D30)', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.emit('heatmap', { rawValue: [[100, 150], 'Formal'], encoding: { kind: 'cell', fields: ['price', 'category'] } });
    expect(session.dispatched).toHaveLength(1); // one gesture = one dispatch
    expect(session.dispatched[0]).toMatchObject({
      verb: 'select',
      viewId: 'heatmap',
      fields: ['price', 'category'],
      values: [[100, 150], 'Formal'],
    });
    expect((session.dispatched[0] as { cause?: unknown }).cause).toEqual({ requestedBy: 'user', computedBy: 'user' }); // no reason was given, so none is written
    view.dispose();
  });

  it('reencode dispatches the 8th verb with a two-slot cause', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.reencode('scatter', 'x', 'rating');
    expect(session.dispatched[0]).toMatchObject({
      verb: 'reencode',
      viewId: 'scatter',
      channel: 'x',
      field: 'rating',
      cause: { requestedBy: 'user' },
    });
    // the step names the binding itself, so with no reason the door says which one; a reason given takes its place
    await view.reencode('scatter', 'x', 'price', 'price tells them apart');
    expect(session.dispatched.map((act) => (act as { cause: { intent?: string } }).cause.intent)).toEqual(['reencode scatter.x → rating', 'price tells them apart']);
    view.dispose();
  });

  it('navigate dispatches the navigate verb with a two-slot cause — with and without a view state (RP-1)', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.navigate('scatter', { x: [0, 100] });
    await view.navigate('map');
    expect(session.dispatched[0]).toMatchObject({
      verb: 'navigate',
      viewId: 'scatter',
      cause: { requestedBy: 'user', intent: 'navigate scatter x:[0, 100]' },
    });
    expect(session.dispatched[1]).toMatchObject({ verb: 'navigate', viewId: 'map', cause: { intent: 'navigate map' } });
    // with a view state, a window ask (a channel left out is `null`: its whole range); without one, no window at all
    expect((session.dispatched[0] as { window?: unknown }).window).toEqual({ x: [0, 100], y: null });
    expect('window' in (session.dispatched[1] as object)).toBe(false);
    view.dispose();
  });

  it('bookmark dispatches the bookmark verb over an in-process session too', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.bookmark('opening brush');
    expect(session.dispatched[0]).toMatchObject({ verb: 'bookmark', label: 'opening brush', cause: { requestedBy: 'user' } });
    view.dispose();
  });

  it('paths state rides overview().paths into state.paths', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    expect(view.getState().paths.current).toBe('main');
    expect(view.getState().paths.list).toEqual([{ name: 'main', tip: '1', steps: 1, lastTs: 0, active: true }]);
    view.dispose();
  });

  it('switchPath / renamePath / newPathAt route to the BR-1 session methods', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.switchPath('premium');
    await view.renamePath('premium', 'premium-end');
    await view.newPathAt('1', 'from-the-top');
    await view.newPathAt('1'); // auto-named
    expect(session.pathCalls).toEqual([
      { op: 'switch', name: 'premium' },
      { op: 'rename', from: 'premium', to: 'premium-end' },
      { op: 'new', commitId: '1', name: 'from-the-top' },
      { op: 'new', commitId: '1', name: undefined },
    ]);
    view.dispose();
  });

  it('bringOver / undo route to the session as the configured principal', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'agent' });
    await view.refresh();
    await view.bringOver('2');
    await view.undo('2');
    expect(session.pathCalls).toEqual([
      { op: 'bringOver', commitId: '2', as: 'agent' },
      { op: 'undo', commitId: '2', as: 'agent' },
    ]);
    view.dispose();
  });

  it('TL-1: archive / restore / discard / adopt route to the session as the configured principal', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await view.archivePath('dead-end');
    await view.restorePath('dead-end');
    await view.discardFromHere('1');
    await view.discardFromHere(); // omitted = from the cursor
    const summary = await view.adoptPath('premium');

    expect(session.pathCalls).toEqual([
      { op: 'archive', name: 'dead-end', as: 'user' },
      { op: 'restore', name: 'dead-end', as: 'user' },
      { op: 'discard', at: '1', as: 'user' },
      { op: 'discard', at: undefined, as: 'user' },
      { op: 'adopt', name: 'premium', as: 'user' },
    ]);
    // the adopt ANSWER is summarized for the UI, reasons and all
    expect(summary).toEqual({
      ok: true,
      path: 'premium',
      applied: 2,
      skipped: 1,
      conflicts: 1,
      skippedReasons: ['a chart is proposed, not replayed'],
    });
    // the session's archived rows ride the snapshot for the modal's reveal
    expect(view.getState().paths.archivedList.map((p) => p.name)).toEqual(['dead-end']);
    view.dispose();
  });

  it('compare returns the normalized plain-language diff and never refreshes (read-only)', async () => {
    const session = fakeSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    const before = session.pathCalls.length;
    const diff = await view.compare('main', 'premium');
    expect(diff).toMatchObject({ ok: true, ancestor: '1', a: { ref: 'main', rows: 3 }, b: { ref: 'premium', rows: 5 } });
    expect(session.pathCalls.length).toBe(before + 1); // exactly the one compare call — no extra overview() churn is asserted below via dispatched
    expect(session.dispatched).toHaveLength(0);
    view.dispose();
  });
});
