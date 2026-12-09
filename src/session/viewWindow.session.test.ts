/**
 * A VIEW'S WINDOW AT THE SESSION: `navigate` with `window` (`./viewWindow.ts`,
 * `./windowAsk.ts`, `session.ts · doWindow`).
 *
 * | law | case                                                                  |
 * |-----|-----------------------------------------------------------------------|
 * | W1  | `navigate` without `window` lands nothing, as it always did           |
 * | W2  | a window lands ONE layout note under `layout:window:<viewId>`, bytes pinned |
 * | W3  | a window filters nothing: twin sessions agree on every count (generated) |
 * | W4  | every refusal is a sentence; nothing lands (case table)               |
 * | W5  | served on `ViewInfo.window`; seek and a branch restore their own      |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeNetworkDef } from '../def/network.fixture.js';
import type { DispatchAction, InteractionSession } from './index.js';
import { userCause, windowDef, windowSession } from './viewWindow.fixture.js';

const cause = userCause();
const windowOf = async (s: InteractionSession, viewId: string) => (await s.overview()).views.find((v) => v.viewId === viewId)!;

describe('W1 — navigate without a window is what it always was', () => {
  it('lands no commit, files no gap, and names the view it went to', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'scatter', field: 'x', value: '60', cause });
    expect(res).toEqual({ ok: true, verb: 'navigate', intent: res.intent, navigatedTo: 'scatter' });
    expect(s.log.records).toHaveLength(0);
    expect(s.gaps()).toHaveLength(0);
    expect((await s.overview()).currentView).toBe('scatter');
    expect('window' in (await windowOf(s, 'scatter'))).toBe(false);
  });

  it('a `window: undefined` key is no window', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: undefined, cause });
    expect(res.ok && res.commit).toBe(undefined);
    expect(s.log.records).toHaveLength(0);
  });
});

describe('W2 — the record is the view’s layout note', () => {
  it('lands ONE commit with the bytes the layout door writes', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80], y: [2, 3] }, cause: userCause('look closer') });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.navigatedTo).toBe('scatter');
    expect(s.log.records).toHaveLength(1);
    const { ts: _ts, ...commit } = res.commit!;
    expect(commit).toEqual({
      id: 's1',
      parent: null,
      viewId: 'layout:window:scatter',
      actorMeta: { actor: 'system', label: 'layout' },
      kind: 'point',
      field: 'window',
      value: '{"x":{"field":"price","lo":60,"hi":80},"y":{"field":"rating","lo":2,"hi":3}}',
      clientViewIds: ['layout:window:scatter'],
      predicateSQL: commit.predicateSQL,
      cause: { requestedBy: 'user', computedBy: 'user', intent: 'look closer' },
    });
    expect((await s.overview()).currentView).toBe('scatter');
  });

  it('a channel left out keeps its window; null shows the whole range again', async () => {
    const s = windowSession();
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { y: [2, 3] }, cause });
    expect((await windowOf(s, 'scatter')).window).toEqual({ x: [60, 80], y: [2, 3] });
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: null }, cause });
    expect((await windowOf(s, 'scatter')).window).toEqual({ y: [2, 3] });
    const last = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { y: null }, cause });
    expect(last.ok && last.commit!.value).toBe('{}');
    expect('window' in (await windowOf(s, 'scatter'))).toBe(false);
  });

  it('a date window keeps the spelling it was given', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-05', '2020-01-12T12:00:00Z'] }, cause });
    expect(res.ok).toBe(true);
    expect((await windowOf(s, 'trend')).window).toEqual({ x: ['2020-01-05', '2020-01-12T12:00:00Z'] });
  });

  it('a session that never sets a window has no window scope in its layouts', async () => {
    const s = windowSession();
    await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 80], cause });
    await s.dispatch({ verb: 'navigate', viewId: 'trend', cause });
    expect((await s.overview()).layouts).toEqual({});
  });
});

describe('W4 — refused at the door, in a sentence, with nothing landed', () => {
  const cases: readonly [string, string, unknown, string][] = [
    ['an unknown view', 'scater', { x: [1, 2] }, 'no declared view "scater"'],
    ['a layout scope', 'layout:dashboard', { x: [1, 2] }, 'is a layout scope'],
    ['not an object', 'scatter', [1, 2], 'a window names x and/or y'],
    ['no channel', 'scatter', {}, 'at least one channel'],
    ['a channel that is not a position', 'scatter', { color: [1, 2] }, '"color" is not a position channel'],
    ['bounds that are not a pair', 'scatter', { x: [1, 2, 3] }, 'the x window is [lo, hi]'],
    ['a channel the view binds nothing on', 'hist', { y: [0, 3] }, 'a histogram is read from zero'],
    ['a view with no encoding', 'plain', { x: [1, 2] }, 'shows no column on x'],
    ['a category axis', 'bar', { x: [1, 2] }, 'a category axis has no window'],
    ['the measure of a bar', 'bar', { y: [60, 80] }, 'a bar is read from zero'],
    ['the measure of a box plot', 'box', { y: [60, 80] }, 'a boxplot is read from zero'],
    ['strings on a number column', 'scatter', { x: ['1', '2'] }, 'takes two finite numbers'],
    ['an infinite bound', 'scatter', { x: [0, Infinity] }, 'takes two finite numbers'],
    ['lo not below hi', 'scatter', { x: [80, 60] }, 'needs its low end first'],
    ['equal bounds', 'scatter', { x: [60, 60] }, 'needs its low end first'],
    ['numbers on a date column', 'trend', { x: [1, 2] }, 'takes two dates'],
    ['unreadable dates', 'trend', { x: ['soon', 'later'] }, 'takes two dates'],
    ['dates out of order', 'trend', { x: ['2020-02-01', '2020-01-01'] }, 'needs its earlier date first'],
  ];
  it.each(cases)('%s', async (_name, viewId, window, detail) => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId, window, cause } as DispatchAction);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.rejection.detail).toContain(detail);
    expect(s.log.records).toHaveLength(0);
    expect((await s.overview()).currentView).toBeNull();
  });

  it('an unknown view carries the closest real names', async () => {
    const res = await windowSession().dispatch({ verb: 'navigate', viewId: 'scater', window: { x: [1, 2] }, cause });
    expect(!res.ok && res.rejection.code).toBe('needs-view');
    expect(!res.ok && res.rejection.nearest?.[0]).toEqual({ viewId: 'scatter', label: 'Price and rating' });
  });

  it('a histogram’s bin axis may take a window: it is a position, not its extent', async () => {
    const res = await windowSession().dispatch({ verb: 'navigate', viewId: 'hist', window: { x: [60, 80] }, cause });
    expect(res.ok).toBe(true);
  });

  it('a layer address and a layered view are refused', async () => {
    const s = buildDashboard(makeNetworkDef()).createSession();
    const layer = await s.dispatch({ verb: 'navigate', viewId: 'net~nodes', window: { x: [0, 1] }, cause });
    expect(!layer.ok && layer.rejection.detail).toContain('not to the layer "net~nodes"');
    const view = await s.dispatch({ verb: 'navigate', viewId: 'net', window: { x: [0, 1] }, cause });
    expect(!view.ok && view.rejection.detail).toContain('drawn in layers');
    expect(s.log.records).toHaveLength(0);
  });

  it('a window too long to record is refused', async () => {
    const long = 'p'.repeat(300);
    const def = windowSessionWith(long);
    const res = await def.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [1, 2], y: [1, 2] }, cause });
    expect(!res.ok && res.rejection.detail).toContain('too long to record');
  });

  it('a table the session cannot read answers needs-backend-data', async () => {
    const s = buildDashboard(windowDef()).createSession({ defaultTable: 'ghost-table' });
    const res = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [1, 2] }, cause });
    expect(!res.ok && res.rejection.code).toBe('needs-backend-data');
  });
});

describe('W3 — a window filters nothing (generated twin sessions)', () => {
  /** mulberry32 */
  const rng = (seed: number) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const ACTS: readonly ((n: () => number) => DispatchAction)[] = [
    (n) => ({ verb: 'filter', viewId: 'scatter', field: 'price', range: [50 + Math.floor(n() * 20), 80 + Math.floor(n() * 30)], cause }),
    (n) => ({ verb: 'select', viewId: 'bar', field: 'category', value: ['Casual', 'Formal', 'Party'][Math.floor(n() * 3)], cause }),
    () => ({ verb: 'filter', viewId: 'scatter', field: 'price', range: null, cause }),
  ];
  const WINDOWS: readonly ((n: () => number) => DispatchAction)[] = [
    (n) => ({ verb: 'navigate', viewId: 'scatter', window: { x: [40 + n() * 10, 70 + n() * 40] }, cause }),
    (n) => ({ verb: 'navigate', viewId: 'scatter', window: { y: [n(), 2 + n() * 3], x: n() < 0.3 ? null : [0, 200] }, cause }),
    (n) => ({ verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-0' + (1 + Math.floor(n() * 5)), '2020-01-2' + Math.floor(n() * 9)] }, cause }),
    () => ({ verb: 'navigate', viewId: 'trend', window: { y: null }, cause }),
  ];
  /** Every count the overview serves, with the ids a twin's extra commits shift taken out. */
  const counts = async (s: InteractionSession) => {
    const o = await s.overview({ rowCounts: true, selectionCounts: true });
    return {
      selectedRowCount: o.selectedRowCount,
      rowCount: Object.fromEntries(o.views.map((v) => [v.viewId, v.rowCount])),
      selections: o.activeSelections.map(({ commitId: _c, ...rest }) => rest),
      filters: o.filters,
      offers: o.offers.length,
    };
  };

  it('random windows on random views never change any count (40 seeds)', async () => {
    for (let seed = 1; seed <= 40; seed++) {
      const next = rng(seed);
      const plain = windowSession();
      const windowed = windowSession();
      for (let step = 0; step < 6; step++) {
        if (next() < 0.5) {
          const act = WINDOWS[Math.floor(next() * WINDOWS.length)]!(next);
          const res = await windowed.dispatch(act);
          expect(res.ok, `seed ${seed}: ${JSON.stringify(act)}`).toBe(true);
        } else {
          const act = ACTS[Math.floor(next() * ACTS.length)]!(next);
          await plain.dispatch(act);
          await windowed.dispatch(act);
        }
        expect(await counts(windowed), `seed ${seed} step ${step}`).toEqual(await counts(plain));
      }
    }
  });
});

describe('W5 — served from the one fold; seek and branch restore their own', () => {
  it('seek back restores the earlier window, and the head the later one', async () => {
    const s = windowSession();
    const first = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [62, 70] }, cause });
    const head = s.head!;
    expect((await windowOf(s, 'scatter')).window).toEqual({ x: [62, 70] });
    expect(s.seek(first.ok ? first.commit!.id : '').ok).toBe(true);
    expect((await windowOf(s, 'scatter')).window).toEqual({ x: [60, 80] });
    expect(s.seek(head).ok).toBe(true);
    expect((await windowOf(s, 'scatter')).window).toEqual({ x: [62, 70] });
  });

  it('a branch keeps its own window', async () => {
    const s = windowSession();
    const base = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    const main = s.paths()[0]!.name;
    s.seek(base.ok ? base.commit!.id : '');
    expect('window' in (await windowOf(s, 'scatter'))).toBe(false);
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { y: [2, 3] }, cause });
    const fork = s.paths().find((p) => p.active)!.name;
    expect((await windowOf(s, 'scatter')).window).toEqual({ y: [2, 3] });
    expect(s.switchPath(main).ok).toBe(true);
    expect((await windowOf(s, 'scatter')).window).toEqual({ x: [60, 80] });
    expect(s.switchPath(fork).ok).toBe(true);
    expect((await windowOf(s, 'scatter')).window).toEqual({ y: [2, 3] });
  });

  it('a window applies only while its channel shows the column it was set on', async () => {
    const s = windowSession();
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating', cause });
    const view = await windowOf(s, 'scatter');
    expect('window' in view).toBe(false);
    expect(view.windowNote).toBe('the x window was set on "price"; x shows "rating" now, so it is not applied');
    await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'price', cause });
    expect((await windowOf(s, 'scatter')).window).toEqual({ x: [60, 80] });
  });

  it('a stored note this version cannot read is served as no window and a sentence', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'layout:window:scatter', field: 'window', value: 'zoomed in a bit', cause });
    expect(res.ok).toBe(true);
    const view = await windowOf(s, 'scatter');
    expect('window' in view).toBe(false);
    expect(view.windowNote).toContain('cannot read');
    // a new window act replaces it
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    expect(await windowOf(s, 'scatter')).toEqual(expect.objectContaining({ window: { x: [60, 80] } }));
    expect('windowNote' in (await windowOf(s, 'scatter'))).toBe(false);
  });

  it('a replay of the log rebuilds the same window', async () => {
    const s = windowSession();
    await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-03', '2020-01-09'] }, cause });
    const t = windowSession();
    const replayed = await t.replay(s.log.records);
    expect(replayed.ok).toBe(true);
    expect((await windowOf(t, 'trend')).window).toEqual({ x: ['2020-01-03', '2020-01-09'] });
  });
});

function windowSessionWith(column: string): InteractionSession {
  const def = windowDef();
  const rows = (def.data['data'] as { rows: Record<string, unknown>[] }).rows.map((r) => ({ ...r, [column]: r['price'], [`${column}2`]: r['rating'] }));
  return buildDashboard({
    ...def,
    data: { data: { rows } },
    encodings: [{ viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: column, y: `${column}2` } }],
  }).createSession();
}
