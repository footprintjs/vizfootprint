// @vitest-environment jsdom
/**
 * A PERSON'S ZOOM ON A REAL SESSION: the scatter mounted through the renderer contract, its `navigate`
 * callback wired to the adapter's `navigate` as a host wires it.
 *
 * | what is done                                  | what is pinned                                                                 |
 * |-----------------------------------------------|--------------------------------------------------------------------------------|
 * | a wheel burst, keys, a pan, a pinch, a reset  | each lands ONE commit; the view then serves the window the chart drew          |
 * | the same window sent by an agent              | a twin session serves the same window: one door, one record                    |
 * | the picture while the act is on its way       | held: the chart never draws the old window between the gesture and the record, and says meanwhile that the window is not recorded yet |
 * | a zoom in and back out                        | in one gesture no commit lands; in two the second commit leaves NO window (the whole range, not a window a few last bits short of it) |
 * | a window the session refuses                  | nothing lands, the adapter files the sentence, the chart draws the record again |
 * | generated gestures between generated acts     | no count moves: a twin session that saw no gesture agrees on every count, and every row is still drawn |
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { emptySelection, scatterRenderer, selectionForView, RENDERER_PROTOCOL_VERSION } from '../../contract/index.js';
import type { NavigateViewState } from '../../contract/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { WINDOW_SETTLE_MS } from './index.js';

polyfillPointerEvent();
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const KINDS = ['north', 'south', 'east'] as const;
/** 12 made-up rows: units 10 … 120, price 2 … 13. */
const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, units: 10 + i * 10, price: 2 + i, kind: KINDS[i % 3]! }));
const SIZE = { width: 520, height: 340 };
const agent = { requestedBy: 'agent', computedBy: 'agent', intent: 'a closer look' } as const;
const user = { requestedBy: 'user', computedBy: 'user' } as const;

type Span = readonly [number, number];
interface Box { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

/**
 * A session with a view `v` and a bar view; a scatter mounted on `v` through the contract, redrawn whenever the
 * store moves. `v` is a point chart of units and price, or (`'bar'`) a bar over a string column, whose window
 * the session refuses.
 */
async function mounted(kind: 'point' | 'bar' = 'point') {
  const dashboard = buildDashboard({
    defaultTable: 'data',
    data: { data: { rows: ROWS, key: 'id', columns: { id: { type: 'string' }, units: { type: 'number' }, price: { type: 'number' }, kind: { type: 'string' } } } },
    actors: { v: { actor: 'user' }, bar: { actor: 'user' } },
    encodings: [
      { viewId: 'v', chartKind: kind, channels: ['x', 'y'], initial: { x: kind === 'point' ? 'units' : 'kind', y: 'price' } },
      { viewId: 'bar', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'kind', y: 'price' } },
    ],
  } as never);
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const el = document.createElement('div');
  document.body.append(el);
  /** Every `navigate` the chart called, with the adapter's answer on its way. */
  const sent: { readonly state: NavigateViewState; readonly outcome: Promise<{ ok: boolean }> }[] = [];
  const live = scatterRenderer().mount(el, {
    viewId: 'v',
    protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: {
      emit() {},
      hover() {},
      reencodeRequest() {},
      navigate(state) {
        const outcome = store.navigate('v', state);
        sent.push({ state, outcome });
        return outcome;
      },
    },
  });
  const served = () => store.getState().views.find((v) => v.viewId === 'v')!;
  const draw = (): void => {
    const view = served();
    live.update({
      rows: ROWS,
      // the chart always draws the two number columns: a session whose view is a bar over a string column refuses the window (below)
      encodings: { x: 'units', y: 'price' },
      selection: store.getState().selections.length === 0 ? emptySelection() : selectionForView(store.getState().selections, 'v'),
      hover: null,
      theme: {},
      size: SIZE,
      ...(view.window === undefined ? {} : { window: view.window }),
      ...(view.windowNote === undefined ? {} : { windowNote: view.windowNote }),
    });
  };
  act(draw);
  const stop = store.subscribe(() => { act(draw); });
  const svg = (): SVGSVGElement => el.querySelector('svg.vzf-scatter')!;
  const keys = (): Element => el.querySelector('.vzf-window-keys')!;
  /** The plot box, read off the keyboard control that covers it. */
  const box = (): Box => {
    const n = (name: string): number => Number(keys().getAttribute(name));
    return { left: n('x'), top: n('y'), width: n('width'), height: n('height') };
  };
  /** The span each axis is drawn on, read from where the first and the last dot stand. */
  const drawn = (): { x: Span; y: Span } => {
    const dots = [...svg().querySelectorAll('circle.vzf-dot')];
    const [a, z] = [dots[0]!, dots[ROWS.length - 1]!];
    const [first, last, b] = [ROWS[0]!, ROWS[ROWS.length - 1]!, box()];
    const perX = (last.units - first.units) / (Number(z.getAttribute('cx')) - Number(a.getAttribute('cx')));
    const xlo = first.units - (Number(a.getAttribute('cx')) - b.left) * perX;
    const perY = (last.price - first.price) / (Number(a.getAttribute('cy')) - Number(z.getAttribute('cy')));
    const ylo = first.price - (b.top + b.height - Number(a.getAttribute('cy'))) * perY;
    return { x: [xlo, xlo + b.width * perX], y: [ylo, ylo + b.height * perY] };
  };
  const at = (fx: number, fy: number): { clientX: number; clientY: number } => {
    const b = box();
    return { clientX: b.left + fx * b.width, clientY: b.top + (1 - fy) * b.height };
  };
  /** Let a wheel or the keys rest, then wait for every answer the adapter owes. */
  const rest = async (): Promise<void> => {
    act(() => { vi.advanceTimersByTime(WINDOW_SETTLE_MS); });
    await act(async () => { await Promise.all(sent.map((s) => s.outcome)); });
  };
  const close = async (): Promise<void> => { stop(); live.unmount(); el.remove(); store.dispose(); await dashboard.close(); };
  return { session, store, sent, served, svg, keys, drawn, at, rest, close, el };
}
type Mounted = Awaited<ReturnType<typeof mounted>>;

const close = (a: Span, b: Span): void => {
  expect(a[0]).toBeCloseTo(b[0], 6);
  expect(a[1]).toBeCloseTo(b[1], 6);
};

/** The gestures, each a whole one: it begins, moves and ends. */
const GESTURES: Readonly<Record<string, (m: Mounted, n: () => number) => void>> = {
  'a wheel burst with Ctrl': (m, n) => {
    const where = m.at(n(), n());
    const deltaY = n() < 0.7 ? -40 : 40;
    for (let i = 0; i < 4; i++) fireEvent.wheel(m.svg(), { deltaY, ctrlKey: true, ...where });
  },
  'the keys': (m, n) => {
    for (const name of ['+', '+', ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'][Math.floor(n() * 4)]!]) fireEvent.keyDown(m.keys(), { key: name });
  },
  'a drag with Shift held': (m, n) => {
    const [from, to] = [m.at(0.5, 0.5), m.at(0.2 + n() * 0.6, 0.2 + n() * 0.6)];
    fireEvent.pointerDown(m.svg(), { ...from, pointerId: 1, shiftKey: true, button: 0 });
    fireEvent.pointerMove(m.svg(), { ...to, pointerId: 1, shiftKey: true });
    fireEvent.pointerUp(m.svg(), { ...to, pointerId: 1, shiftKey: true });
  },
  'two fingers': (m, n) => {
    const spread = 0.1 + n() * 0.3;
    fireEvent.pointerDown(m.svg(), { ...m.at(0.45, 0.5), pointerId: 1, pointerType: 'touch' });
    fireEvent.pointerDown(m.svg(), { ...m.at(0.55, 0.5), pointerId: 2, pointerType: 'touch' });
    fireEvent.pointerMove(m.svg(), { ...m.at(0.5 + spread, 0.5), pointerId: 2, pointerType: 'touch' });
    fireEvent.pointerUp(m.svg(), { ...m.at(0.5 + spread, 0.5), pointerId: 2, pointerType: 'touch' });
    fireEvent.pointerUp(m.svg(), { ...m.at(0.45, 0.5), pointerId: 1, pointerType: 'touch' });
  },
  'the 0 key': (m) => {
    fireEvent.keyDown(m.keys(), { key: '0' });
  },
};

describe('a gesture on a chart bound to a session', () => {
  it.each(['a wheel burst with Ctrl', 'the keys', 'a drag with Shift held', 'two fingers'] as const)('%s lands one commit, and the view serves the window the chart drew', async (name) => {
    const m = await mounted();
    const other = await mounted();
    try {
      const whole = m.drawn();
      // a pan moves a window, and the whole range has nowhere to go: it starts from a window an agent set
      if (name === 'a drag with Shift held') {
        await m.session.dispatch({ verb: 'navigate', viewId: 'v', window: { x: [40, 80], y: null }, cause: agent } as never, { as: 'agent' } as never);
        await act(async () => { await m.store.refresh(); });
        close(m.drawn().x, [40, 80]);
      }
      const commits = m.store.getState().commits.length;
      const start = m.drawn();
      GESTURES[name]!(m, () => 0.3);
      // the chart shows the gesture before anything is recorded, and says it is a window with a way back
      const live = m.drawn();
      expect(Math.abs(live.x[0] - start.x[0]) + Math.abs(live.x[1] - start.x[1])).toBeGreaterThan(1);
      expect(m.el.querySelector('.vzf-window-words')!.textContent).toContain('nothing is filtered');
      expect(m.el.querySelector('.vzf-window-reset')).not.toBeNull();
      await m.rest();

      expect(m.sent).toHaveLength(1);
      expect((await m.sent[0]!.outcome).ok).toBe(true);
      expect(m.store.getState().commits.length).toBe(commits + 1);
      // what the record serves is what the gesture drew, and what the chart draws now
      const window = m.served().window!;
      close(window.x as Span, live.x);
      close(m.drawn().x, live.x);
      close(m.drawn().y, live.y);
      expect(m.el.querySelector('.vzf-window-words')!.textContent).toContain('nothing is filtered');

      // the same window from an agent, through the session door, is the same record
      const sentState = m.sent[0]!.state as { x?: unknown; y?: unknown };
      const same = { verb: 'navigate', viewId: 'v', window: { x: sentState.x ?? null, y: sentState.y ?? null }, cause: agent };
      expect(((await other.session.dispatch(same as never, { as: 'agent' } as never)) as { ok: boolean }).ok).toBe(true);
      await other.store.refresh();
      expect(other.served().window).toEqual(window);

      // the way back: the 0 key lands one more commit, and the whole range is drawn again
      GESTURES['the 0 key']!(m, () => 0);
      await m.rest();
      expect(m.sent).toHaveLength(2);
      expect(m.store.getState().commits.length).toBe(commits + 2);
      expect(m.served().window).toBeUndefined();
      close(m.drawn().x, whole.x);
      close(m.drawn().y, whole.y);
    } finally {
      await m.close();
      await other.close();
    }
  });

  it('the chart never draws the old window between the gesture and the record', async () => {
    const m = await mounted();
    try {
      GESTURES['the keys']!(m, () => 0);
      const live = m.drawn();
      const seen: Span[] = [];
      const watch = new MutationObserver(() => { seen.push(m.drawn().x); });
      watch.observe(m.el, { subtree: true, attributes: true, childList: true });
      // the keys rest and the act is sent: until the session answers, the chart says the window is not recorded yet
      act(() => { vi.advanceTimersByTime(WINDOW_SETTLE_MS); });
      expect(m.sent).toHaveLength(1);
      expect(m.el.querySelector('.vzf-window-words')!.textContent).toMatch(/; nothing is filtered; not recorded yet$/);
      expect(m.el.querySelector('[data-vzf="window-waiting"]')).toBe(m.keys());
      await m.rest();
      watch.disconnect();
      // answered: the words are the record's
      expect(m.el.querySelector('.vzf-window-words')!.textContent).toMatch(/; nothing is filtered$/);
      expect(m.el.querySelector('[data-vzf="window-waiting"]')).toBeNull();
      // every change of the markup on the way is read (a host that hands no promise back shows the old window here)
      for (const x of seen) close(x, live.x);
      close(m.drawn().x, live.x);
    } finally {
      await m.close();
    }
  });

  it('a zoom in and back out: in one gesture no commit lands; in two, the second commit leaves no window and the chart says none', async () => {
    const m = await mounted();
    try {
      const commits = m.store.getState().commits.length;
      const whole = m.drawn();
      const where = m.at(0.3, 0.6);
      const turn = (deltaY: number, times: number): void => { for (let i = 0; i < times; i++) fireEvent.wheel(m.svg(), { deltaY, ctrlKey: true, ...where }); };
      // one gesture: three notches in, three out, at one point
      turn(-100, 3);
      expect(m.drawn().x[1] - m.drawn().x[0]).toBeLessThan((whole.x[1] - whole.x[0]) / 2);
      turn(100, 3);
      await m.rest();
      expect(m.sent).toHaveLength(0);
      expect(m.store.getState().commits.length).toBe(commits);
      // two gestures: in (one commit, a window), then out (one more commit, and no window is left)
      turn(-100, 3);
      await m.rest();
      expect(m.served().window).toBeDefined();
      turn(100, 3);
      await m.rest();
      expect(m.sent.map((s) => s.state)).toEqual([expect.objectContaining({ x: expect.any(Array) }), {}]);
      expect(m.store.getState().commits.length).toBe(commits + 2);
      expect(m.served().window).toBeUndefined();
      expect(m.el.querySelector('.vzf-window-words')).toBeNull();
      expect(m.el.querySelector('.vzf-window-reset')).toBeNull();
      close(m.drawn().x, whole.x);
      close(m.drawn().y, whole.y);
    } finally {
      await m.close();
    }
  });

  it('a window the session refuses lands nothing: the adapter files the sentence and the chart draws the record again', async () => {
    // the session's view is a bar over a string column, so it has no x window; the chart was handed numbers
    const m = await mounted('bar');
    try {
      const commits = m.store.getState().commits.length;
      const gaps = m.store.getState().gaps.length;
      const whole = m.drawn();
      fireEvent.keyDown(m.keys(), { key: '+' });
      expect(m.drawn().x[1] - m.drawn().x[0]).toBeCloseTo((whole.x[1] - whole.x[0]) / 2, 6);
      await m.rest();
      expect(m.sent).toHaveLength(1);
      expect((await m.sent[0]!.outcome).ok).toBe(false);
      expect(m.store.getState().commits.length).toBe(commits);
      expect(m.store.getState().gaps).toHaveLength(gaps + 1);
      expect(m.store.getState().gaps.at(-1)!.detail).toContain('"kind" on x is a string column');
      // the picture is the record's again: the whole range, no window words, no reset control
      close(m.drawn().x, whole.x);
      close(m.drawn().y, whole.y);
      expect(m.el.querySelector('.vzf-window-words')).toBeNull();
      expect(m.el.querySelector('.vzf-window-reset')).toBeNull();
    } finally {
      await m.close();
    }
  });
});

describe('a gesture filters nothing (generated twin sessions)', () => {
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
  const ACTS: readonly ((n: () => number) => unknown)[] = [
    (n) => ({ verb: 'filter', viewId: 'v', field: 'units', range: [10 + Math.floor(n() * 40), 60 + Math.floor(n() * 60)], cause: user }),
    (n) => ({ verb: 'select', viewId: 'bar', field: 'kind', value: KINDS[Math.floor(n() * 3)], cause: user }),
    () => ({ verb: 'filter', viewId: 'v', field: 'units', range: null, cause: user }),
  ];
  /** Every count the overview serves and the selections' `keeps`, with the ids a twin's extra commits shift taken out. */
  const counts = async (session: Mounted['session']) => {
    const o = await session.overview({ rowCounts: true, selectionCounts: true } as never) as unknown as {
      selectedRowCount: unknown; filters: unknown;
      views: { viewId: string; rowCount: unknown }[];
      activeSelections: { commitId: unknown; keeps?: unknown; keepsNotJudged?: unknown }[];
    };
    return {
      selectedRowCount: o.selectedRowCount,
      rowCount: Object.fromEntries(o.views.map((v) => [v.viewId, v.rowCount])),
      selections: o.activeSelections.map(({ commitId: _c, ...rest }) => rest),
      keeps: o.activeSelections.map((a) => a.keeps ?? a.keepsNotJudged),
      filters: o.filters,
    };
  };

  it('random gestures between random acts never move a count, and every row stays drawn (12 seeds)', async () => {
    const names = Object.keys(GESTURES);
    for (let seed = 1; seed <= 12; seed++) {
      const next = rng(seed);
      const plain = await mounted();
      const zoomed = await mounted();
      try {
        let gestures = 0;
        for (let step = 0; step < 6; step++) {
          if (next() < 0.6) {
            const before = zoomed.sent.length;
            GESTURES[names[Math.floor(next() * names.length)]!]!(zoomed, next);
            await zoomed.rest();
            gestures += zoomed.sent.length - before;
            expect(zoomed.sent.length - before, `seed ${seed} step ${step}: one act at most`).toBeLessThanOrEqual(1);
          } else {
            const action = ACTS[Math.floor(next() * ACTS.length)]!(next);
            await plain.session.dispatch(action as never);
            await zoomed.session.dispatch(action as never);
            await act(async () => { await zoomed.store.refresh(); });
          }
          expect(await counts(zoomed.session), `seed ${seed} step ${step}`).toEqual(await counts(plain.session));
          expect(zoomed.svg().querySelectorAll('circle.vzf-dot'), `seed ${seed} step ${step}: every row drawn`).toHaveLength(ROWS.length);
        }
        for (const s of zoomed.sent) expect((await s.outcome).ok, `seed ${seed}`).toBe(true);
        // each gesture that moved the window is one commit, and nothing else of the twin's record differs in number
        expect(zoomed.session.log.records.length - plain.session.log.records.length, `seed ${seed}`).toBe(gestures);
      } finally {
        await plain.close();
        await zoomed.close();
      }
    }
  });
});
