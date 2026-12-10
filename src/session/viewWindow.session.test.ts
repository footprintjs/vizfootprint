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
 * | V1  | one door: the plain layout door refuses the `window:` scope; a stored window the judge refuses is never served |
 * | V6  | a reset of nothing lands nothing; `layouts` never carries the window scope |
 * | V7  | a window outside the data, and one wider than it                       |
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../agent/index.js';
import { buildDashboard } from '../def/index.js';
import { makeNetworkDef } from '../def/network.fixture.js';
import type { CommitRecord } from '../log/index.js';
import { commitWords, type DispatchAction, type InteractionSession } from './index.js';
import { windowViewOf, windowWords } from './orderedHistory/sentence/windowWords.js';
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
    ['a channel that is not a position', 'scatter', { color: [1, 2] }, 'the window holds a key a window does not have: "color" — a window has x and y'],
    ['bounds that are not a pair', 'scatter', { x: [1, 2, 3] }, 'the x window holds 3 bounds — at most 2'],
    ['a getter, never called', 'scatter', Object.defineProperty({}, 'x', { enumerable: true, get: () => [60, 80] }), 'the window.x is a getter, not a value — it is read as data'],
    ['a getter on a bound', 'scatter', { x: Object.defineProperty([60, 0], 1, { get: () => 80 }) }, 'window.x[1] is a getter'],
    ['a Proxy that throws', 'scatter', new Proxy({}, { ownKeys: () => { throw new Error('no'); } }), 'the window could not be read: reading it threw'],
    ['a reset on a view that can have no window there', 'bar', { y: null }, 'a bar is read from zero'],
    ['a reset on a view with no encoding', 'plain', { x: null }, 'shows no column on x'],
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
    ['unreadable dates', 'trend', { x: ['soon', 'later'] }, 'the low end of the x window is "soon", which is not a date this library reads — write it in ISO 8601, for example "2020-01-05" or "2020-01-05T10:30:00Z"'],
    ['a date only a lenient reader takes', 'trend', { x: ['2020-01-01', 'Jan 5 2020'] }, 'the high end of the x window is "Jan 5 2020", which is not a date this library reads'],
    ['a day its month does not have', 'trend', { x: ['2020-02-30', '2020-03-05'] }, 'the low end of the x window is "2020-02-30", which is not a date this library reads'],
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

  it('a date end a filter range refuses is refused by the window in the range\'s own words (one rule for both)', async () => {
    const cause = userCause();
    for (const end of ['Jan 5 2020', '2026/01/04', '2024-02-30']) {
      const filter = await windowSession().dispatch({ verb: 'filter', viewId: 'trend', field: 'day', range: [end, '2020-01-20'], cause } as DispatchAction);
      const window = await windowSession().dispatch({ verb: 'navigate', viewId: 'trend', window: { x: [end, '2020-01-20'] }, cause } as DispatchAction);
      if (filter.ok || window.ok) throw new Error(`expected both to refuse ${end}`);
      const words = `is "${end}", which is not a date this library reads — write it in ISO 8601, for example "2020-01-05" or "2020-01-05T10:30:00Z"`;
      expect(filter.rejection.detail).toContain(words);
      expect(window.rejection.detail).toContain(`the low end of the x window ${words}`);
    }
  });

  it('an unknown view carries the closest real names', async () => {
    const res = await windowSession().dispatch({ verb: 'navigate', viewId: 'scater', window: { x: [1, 2] }, cause });
    expect(!res.ok && res.rejection.code).toBe('needs-view');
    expect(!res.ok && res.rejection.nearest?.[0]).toEqual({ viewId: 'scatter', label: 'Price and rating' });
  });

  it('a histogram’s bin axis may take a window: it is a position, not its extent', async () => {
    const res = await windowSession().dispatch({ verb: 'navigate', viewId: 'hist', window: { x: [60, 80] }, cause });
    expect(res.ok).toBe(true);
    // the whole window a host sends, null where it shows none: the count axis's reset is a reset of nothing
    const whole = await windowSession().dispatch({ verb: 'navigate', viewId: 'hist', window: { x: [60, 80], y: null }, cause });
    expect(whole.ok).toBe(true);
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
  /** Every count the overview serves, the selections' `keeps`, with the ids a twin's extra commits shift taken out. */
  const counts = async (s: InteractionSession) => {
    const o = await s.overview({ rowCounts: true, selectionCounts: true });
    return {
      selectedRowCount: o.selectedRowCount,
      rowCount: Object.fromEntries(o.views.map((v) => [v.viewId, v.rowCount])),
      selections: o.activeSelections.map(({ commitId: _c, ...rest }) => rest),
      keeps: o.activeSelections.map((a) => a.keeps ?? a.keepsNotJudged),
      filters: o.filters,
      offers: o.offers.length,
    };
  };
  /**
   * The whole `viz.whats_here` answer, less what a window act moves by design: the view's own
   * `window`/`windowNote`, the position it went to, and the ids, stamps and steps its extra commits take.
   */
  const MOVED = new Set(['asOf', 'basis', 'time', 'paths', 'currentView', 'window', 'windowNote', 'commitId']);
  const strip = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(strip);
    if (value === null || typeof value !== 'object') return typeof value === 'string' && /^(o-)?s\d+$/.test(value) ? 'id' : value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => !MOVED.has(key)).map(([key, v]) => [key, strip(v)]));
  };
  const whatsHere = async (s: InteractionSession) => strip(await vizAsTools(s).call('viz.whats_here'));
  /** The history in words, less the window acts themselves. */
  const sentences = (s: InteractionSession) => s.log.records.filter((r) => windowViewOf(r.viewId, r.field) === undefined).map((r) => commitWords(r));

  it('random windows on random views never change any count, any `viz.whats_here` answer or any other act’s words (40 seeds)', async () => {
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
        expect(await whatsHere(windowed), `seed ${seed} step ${step}: viz.whats_here`).toEqual(await whatsHere(plain));
        expect(sentences(windowed), `seed ${seed} step ${step}: history`).toEqual(sentences(plain));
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
    const t = windowSession();
    expect((await t.replay([await craftedWindow('scatter', 'zoomed in a bit')])).ok).toBe(true);
    const view = await windowOf(t, 'scatter');
    expect('window' in view).toBe(false);
    expect(view.windowNote).toContain('cannot read');
    // a new window act replaces it
    await t.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    expect(await windowOf(t, 'scatter')).toEqual(expect.objectContaining({ window: { x: [60, 80] } }));
    expect('windowNote' in (await windowOf(t, 'scatter'))).toBe(false);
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

describe('V1 — one door and one judge, on the write side and the read side', () => {
  it('the plain layout door refuses the window scope, naming the window door, and lands nothing', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'layout:window:bar', field: 'window', value: '{"y":{"field":"price","lo":60,"hi":80}}', cause });
    expect(!res.ok && res.rejection.detail).toBe('the "window:" layout scope is reserved for a view\'s window: set it with navigate on the view ("bar") with window: { x?, y? }');
    expect(s.log.records).toHaveLength(0);
    // any prop under the scope, and the bare scope
    const other = await s.dispatch({ verb: 'navigate', viewId: 'layout:window:', field: 'preset', value: 'grid', cause });
    expect(!other.ok && other.rejection.detail).toContain('is reserved for a view\'s window');
    // other layout scopes land as they always did
    expect((await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause })).ok).toBe(true);
  });

  it('through `viz.dispatch` too', async () => {
    const s = buildDashboard(windowDef()).createSession({ as: 'agent' });
    const res = (await vizAsTools(s).call('viz.dispatch', { verb: 'navigate', viewId: 'layout:window:scatter', field: 'window', value: '{"x":{"field":"price","lo":60,"hi":80}}' })) as Record<string, unknown>;
    expect(res['ok']).toBe(false);
    expect((res['gap'] as { detail: string }).detail).toContain('reserved for a view\'s window');
    expect(s.log.records).toHaveLength(0);
  });

  it.each([
    ['a y window on a bar', 'bar', '{"y":{"field":"price","lo":60,"hi":80}}', 'a bar is read from zero'],
    ['numbers on a date column', 'trend', '{"x":{"field":"day","lo":1,"hi":2}}', 'takes two dates'],
    ['dates on a number column', 'scatter', '{"x":{"field":"price","lo":"2020-01-01","hi":"2020-02-01"}}', 'takes two finite numbers'],
    ['a window on a view with no encoding', 'plain', '{"x":{"field":"price","lo":1,"hi":2}}', 'x shows no column now'],
  ])('a stored %s (from a replayed log) is never served as a window', async (_name, viewId, value, detail) => {
    const t = windowSession();
    expect((await t.replay([await craftedWindow(viewId, value)])).ok).toBe(true);
    const view = await windowOf(t, viewId);
    expect('window' in view).toBe(false);
    expect(view.windowNote).toContain(detail);
    expect(view.windowNote).toContain('not applied');
    // and `viz.whats_here` serves the same: no window, the note, no raw scope
    const here = (await vizAsTools(t).call('viz.whats_here')) as { views: { viewId: string; window?: unknown; windowNote?: string }[]; layouts: Record<string, unknown> };
    const served = here.views.find((v) => v.viewId === viewId)!;
    expect(served.window).toBeUndefined();
    expect(served.windowNote).toBe(view.windowNote);
    expect(Object.keys(here.layouts)).toEqual([]);
  });

  it('a stored window with one end no range reads drops that channel alone, in the range\'s words, and keeps the other', async () => {
    const t = windowSession();
    const value = '{"x":{"field":"day","lo":"2020-01-01","hi":"2020-02-30"},"y":{"field":"price","lo":1,"hi":5}}';
    expect((await t.replay([await craftedWindow('trend', value)])).ok).toBe(true);
    const view = await windowOf(t, 'trend');
    expect(view.window).toEqual({ y: [1, 5] });
    const words = 'the high end of the x window is "2020-02-30", which is not a date this library reads — write it in ISO 8601, for example "2020-01-05" or "2020-01-05T10:30:00Z"';
    expect(view.windowNote).toBe(`the x window recorded for this view is not one it can take (${words}), so it is not applied`);
    // the history names the refused end in the same words
    const [record] = t.log.records;
    expect(windowWords(record!)).toBe(`asked trend to show x (day) from 2020-01-01 to 2020-02-30 (not applied: ${words}) and y (price) from 1 to 5; nothing is filtered`);
  });

  it('a window whose ends are below one millisecond apart is taken in the order a range takes them', async () => {
    const s = windowSession();
    const bounds = ['2020-01-03T00:00:00.0001Z', '2020-01-03T00:00:00.0009Z'] as const;
    const range = await s.dispatch({ verb: 'filter', viewId: 'trend', field: 'day', range: [...bounds], cause } as DispatchAction);
    const res = await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: [...bounds] }, cause } as DispatchAction);
    expect(range.ok).toBe(true);
    expect(res.ok).toBe(true);
    expect((await windowOf(s, 'trend')).window).toEqual({ x: [...bounds] });
    const swapped = await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: [bounds[1], bounds[0]] }, cause } as DispatchAction);
    expect(!swapped.ok && swapped.rejection.detail).toContain('needs its earlier date first');
  });

  it('a bring-over re-lands a window through the window door', async () => {
    const s = windowSession();
    const base = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
    const set = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    s.seek(base.ok ? base.commit!.id : '');
    await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-02', '2020-01-09'] }, cause }); // a fork
    const brought = await s.bringOver(set.ok ? set.commit!.id : '');
    expect(brought.ok).toBe(true);
    expect((await windowOf(s, 'scatter')).window).toEqual({ x: [60, 80] });
    expect(brought.ok && brought.commit!.viewId).toBe('layout:window:scatter');
    expect(brought.ok && brought.commit!.cause.replayedFrom).toBe(set.ok ? set.commit!.id : '');
  });

  it('a bring-over of a reset re-lands the reset where the target holds a window, and nothing where it holds none', async () => {
    const s = windowSession();
    const base = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    const reset = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: null }, cause });
    s.seek(base.ok ? base.commit!.id : '');
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [70, 90] }, cause }); // a fork holding a window
    const brought = await s.bringOver(reset.ok ? reset.commit!.id : '');
    expect(brought.ok).toBe(true);
    expect('window' in (await windowOf(s, 'scatter'))).toBe(false);
    const again = await s.bringOver(reset.ok ? reset.commit!.id : '');
    expect(again.ok && again.commit).toBeUndefined();
  });

  it('a bring-over refuses a window set on another column than the target shows', async () => {
    const s = windowSession();
    const base = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
    const set = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    s.seek(base.ok ? base.commit!.id : '');
    await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating', cause });
    const records = s.log.records.length;
    const brought = await s.bringOver(set.ok ? set.commit!.id : '');
    expect(!brought.ok && brought.gap.detail).toBe('the x window in this step was set on "price"; x shows "rating" here, so it cannot be brought over');
    expect(s.log.records).toHaveLength(records);
  });

  it('a bring-over answers needs-backend-data when the table cannot be read, and a gap for a view this definition does not declare', async () => {
    const s = windowSession();
    const base = await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause });
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    s.seek(base.ok ? base.commit!.id : '');
    await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'stack', cause });
    const ghostWindow = { ...s.log.records[1]!, id: 'g1', viewId: 'layout:window:ghost', clientViewIds: ['layout:window:ghost'] };
    const log = [...s.log.records, ghostWindow];
    const unread = buildDashboard(windowDef()).createSession({ defaultTable: 'ghost-table' });
    expect((await unread.replay(log)).ok).toBe(true);
    unread.seek(log[2]!.id);
    const blind = await unread.bringOver(log[1]!.id);
    expect(!blind.ok && blind.gap.code).toBe('needs-backend-data');
    const t = windowSession();
    expect((await t.replay(log)).ok).toBe(true);
    t.seek(log[2]!.id);
    const ghost = await t.bringOver('g1');
    expect(!ghost.ok && ghost.gap.detail).toContain('the x window in this step was set on "price"; x shows no column here');
  });
});

describe('V6 — a reset of nothing lands nothing; the layouts never carry a window', () => {
  it('a reset of a channel holding no window lands no commit, as navigate without a window', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: null, y: null }, cause });
    expect(res).toEqual({ ok: true, verb: 'navigate', intent: res.intent, navigatedTo: 'scatter' });
    expect(s.log.records).toHaveLength(0);
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    // y holds nothing: a reset of y alone changes nothing
    expect((await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { y: null }, cause })).ok).toBe(true);
    expect(s.log.records).toHaveLength(1);
  });

  it('`layouts` never carries the window scope; other scopes are served as before', async () => {
    const s = windowSession();
    await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause });
    expect((await s.overview()).layouts).toEqual({});
    await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause });
    expect((await s.overview()).layouts).toEqual({ dashboard: { preset: 'grid' } });
  });
});

describe('V5 — a window act moves the position (a stated behaviour change)', () => {
  it('in a session that requires an offer, an act prepared before a window act is refused as stale', async () => {
    const s = buildDashboard(windowDef()).createSession({ requireOffer: true });
    const { asOf } = await s.overview();
    expect((await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause })).ok).toBe(true);
    const stale = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', asOf, cause });
    expect(!stale.ok && stale.rejection.code).toBe('stale-offer');
    const fresh = (await s.overview()).asOf;
    expect((await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', asOf: fresh, cause })).ok).toBe(true);
  });
});

describe('V7 — a window outside the data, and one wider than it', () => {
  it.each([
    ['fully outside the data', { x: [1000, 2000] }, { x: [1000, 2000] }, 'asked scatter to show x (price) from 1000 to 2000; nothing is filtered'],
    ['wider than the data', { x: [-1000, 1000], y: [-50, 50] }, { x: [-1000, 1000], y: [-50, 50] }, 'asked scatter to show x (price) from -1000 to 1000 and y (rating) from -50 to 50; nothing is filtered'],
  ] as const)('a window %s lands, is served as asked, filters nothing, and is said as asked', async (_name, ask, served, words) => {
    const s = windowSession();
    const before = await s.overview({ rowCounts: true });
    const res = await s.dispatch({ verb: 'navigate', viewId: 'scatter', window: ask, cause });
    expect(res.ok).toBe(true);
    expect((await windowOf(s, 'scatter')).window).toEqual(served);
    const after = await s.overview({ rowCounts: true });
    expect(after.views.map((v) => v.rowCount)).toEqual(before.views.map((v) => v.rowCount));
    expect(after.selectedRowCount).toBe(before.selectedRowCount);
    expect(commitWords(res.ok ? res.commit! : ({} as never))).toBe(words);
  });
  it('a date window outside the data, on the line', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: ['2030-01-01', '2030-02-01'] }, cause });
    expect(res.ok).toBe(true);
    expect((await windowOf(s, 'trend')).window).toEqual({ x: ['2030-01-01', '2030-02-01'] });
  });
});

/** One window commit as another writer could have made it, for a replay to land: the real commit's shape, a value set by hand. */
async function craftedWindow(viewId: string, value: string): Promise<CommitRecord> {
  const s = windowSession();
  await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause });
  const [real] = s.log.records;
  const id = `layout:window:${viewId}`;
  return { ...real!, viewId: id, field: 'window', value, clientViewIds: [id] };
}

function windowSessionWith(column: string): InteractionSession {
  const def = windowDef();
  const rows = (def.data['data'] as { rows: Record<string, unknown>[] }).rows.map((r) => ({ ...r, [column]: r['price'], [`${column}2`]: r['rating'] }));
  return buildDashboard({
    ...def,
    data: { data: { rows } },
    encodings: [{ viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: column, y: `${column}2` } }],
  }).createSession();
}
