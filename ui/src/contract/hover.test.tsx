// @vitest-environment jsdom
/**
 * THE CONTRACT'S `hover`, SPOKEN BY THE FIRST-PARTY RENDERERS — both ways,
 * through the real path: buildDashboard → session → store → the session's row
 * door (`layerRowsFor`) → the host's aggregate (bars, bins: each mark's row ids
 * listed) → the renderer factory (plain view, and the frame's layers through
 * `frameFor`). The rows are in `hover.coverage.helpers.ts`.
 *
 * | case                                                   | today (4.9.0)                       | after                                                                                   |
 * |--------------------------------------------------------|-------------------------------------|-----------------------------------------------------------------------------------------|
 * | scatter · inbound · a point's row hovered              | nothing drawn                       | that point wears `vzf-hovered`, `data-hovered="all"`; its title ends `· hovered`        |
 * | line · inbound · one of a dot's two rows               | nothing drawn                       | the dot: `some`, `· 1 of 2 rows hovered`; its series' path widened (`some`)             |
 * | line · inbound · every row of a series                 | nothing drawn                       | every dot of it and its path: `all`; the other series untouched                         |
 * | bar · inbound · one of a bar's three rows (partial)    | nothing drawn                       | `some` (dashed outline), name `… — 1 of 3 rows hovered`                                 |
 * | bar · inbound · all three rows                         | nothing drawn                       | `all`, name `… — all 3 rows hovered`; a one-row bar says `hovered`                      |
 * | histogram · inbound · partial and whole bins           | nothing drawn                       | the drawn bin `some`/`all`; the bucket's name says how many                             |
 * | any · inbound · `null`, `[]`, or ids no mark holds     | nothing drawn                       | the markup of `null`, to the byte; no `[data-hovered]` anywhere                         |
 * | any · inbound · hovered                                | —                                   | no mark moves or resizes (same x/y/width/height/r/d)                                    |
 * | scatter · outbound · pointer enter / leave a point     | silent                              | `hover(['r4'])`, then `hover(null)`                                                     |
 * | line · outbound · pointer on a dot / on a path         | silent                              | the dot's bucket ids / the series' ids; leave → `null`                                  |
 * | bar, histogram · outbound · pointer                    | silent                              | the mark's listed row ids; leave → `null`                                               |
 * | bar, histogram, line series · outbound · keyboard      | silent                              | focus → the mark's ids; blur → `null` (the line series when it is a button)             |
 * | any · outbound · a TOUCH pointer                       | silent                              | silent (the tap is the selection)                                                       |
 * | any · outbound · a mark whose row names no id          | silent                              | silent, and never drawn hovered                                                         |
 * | frame · a point layer and a line layer                 | nothing drawn, silent               | both layers read the frame's one hover; each speaks through its OWN layer bundle        |
 * | frame · one bar layer / one histogram layer            | nothing drawn, silent               | the same as the plain view, through the layer bundle                                    |
 * | box plot, heatmap, table, map, network                 | silent                              | unchanged (the second job)                                                              |
 *
 * Every case runs on untyped inline rows and on rows with declared column types.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { barRenderer, histogramRenderer, layeredRenderer, lineRenderer, scatterRenderer } from './renderers.js';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { ENCODINGS, mount, openDashboard, spies, stackState, stateOf, viewRows } from './hover.coverage.helpers.js';
import type { RenderRow, Renderer } from './types.js';

polyfillPointerEvent();

afterEach(() => {
  document.body.replaceChildren();
});

type Kind = 'scatter' | 'line' | 'bars' | 'hist';
const RENDERERS: Readonly<Record<Kind, () => Renderer>> = {
  scatter: () => scatterRenderer(),
  line: () => lineRenderer({ selectSeries: true, legend: false }),
  bars: () => barRenderer(),
  hist: () => histogramRenderer(),
};
/** The element that SHOWS each kind's hover, and the element whose name SAYS it. */
const DRAWN: Readonly<Record<Kind, string>> = { scatter: 'circle.vzf-dot', line: 'circle.vzf-line-dot, path.vzf-line-path', bars: '.vzf-barrect', hist: '.vzf-histbar' };
const NAMED: Readonly<Record<Kind, string>> = { scatter: 'circle.vzf-dot > title', line: 'circle.vzf-line-dot > title', bars: '.vzf-barrect', hist: '.vzf-hist-hit' };

/** Draw one plain view under a hover, through its factory. */
async function drawn(kind: Kind, typed: boolean, hover: readonly string[] | null, rowsOf?: (rows: readonly RenderRow[]) => readonly RenderRow[]) {
  const { session } = await openDashboard(typed);
  const rows = (await viewRows(session))[kind];
  const callbacks = spies();
  const view = mount(RENDERERS[kind](), kind, callbacks);
  const paint = (keys: readonly string[] | null): void => view.mounted.update(stateOf(kind, rowsOf ? rowsOf(rows) : rows, ENCODINGS[kind], keys));
  paint(hover);
  return { ...view, callbacks, paint };
}

/** What each drawn mark shows: its `data-hovered` (or `-`), in document order. */
const shown = (el: HTMLElement, kind: Kind): string[] => [...el.querySelectorAll(DRAWN[kind])].map((m) => `${m.tagName}:${m.getAttribute('data-hovered') ?? '-'}`);
/** What each named mark says about the hover, in document order (`''` when it says nothing). */
const said = (el: HTMLElement, kind: Kind): string[] =>
  [...el.querySelectorAll(NAMED[kind])].map((m) => {
    const name = m.tagName === 'title' ? m.textContent! : m.getAttribute('aria-label')!;
    return /(?:·|—) ((?:all \d+ rows |\d+ of \d+ rows )?hovered)/.exec(name)?.[1] ?? '';
  });

describe.each([
  ['untyped inline rows', false],
  ['rows with declared column types', true],
] as const)('inbound: RenderState.hover draws the marks of the hovered rows — %s', (_name, typed) => {
  it.each([
    // scatter: one point per row, r1…r6 in row order
    ['scatter', ['r4'], ['circle:-', 'circle:-', 'circle:-', 'circle:all', 'circle:-', 'circle:-'], ['', '', '', 'hovered', '', '']],
    // line: paths a, b; dots a@0 (r1 r2), a@2 (r3), b@3 (r4), b@4 (r6), b@6 (r5) — a series' path comes before its dots
    ['line', ['r1'], ['path:some', 'circle:some', 'circle:-', 'path:-', 'circle:-', 'circle:-', 'circle:-'], ['1 of 2 rows hovered', '', '', '', '']],
    ['line', ['r1', 'r2', 'r3'], ['path:all', 'circle:all', 'circle:all', 'path:-', 'circle:-', 'circle:-', 'circle:-'], ['all 2 rows hovered', 'hovered', '', '', '']],
    // bars: East (r1 r2 r3), West (r4 r5), North (r6)
    ['bars', ['r1'], ['rect:some', 'rect:-', 'rect:-'], ['1 of 3 rows hovered', '', '']],
    ['bars', ['r1', 'r2', 'r3', 'r6'], ['rect:all', 'rect:-', 'rect:all'], ['all 3 rows hovered', '', 'hovered']],
    // bins: 0–2 (r1 r2), 2–4 (r3 r4), 4–6 (r5 r6)
    ['hist', ['r1'], ['rect:some', 'rect:-', 'rect:-'], ['1 of 2 rows hovered', '', '']],
    ['hist', ['r1', 'r2', 'r3'], ['rect:all', 'rect:some', 'rect:-'], ['all 2 rows hovered', '1 of 2 rows hovered', '']],
  ] as const)('%s under %j', async (kind, hover, marks, words) => {
    const { el } = await drawn(kind, typed, hover);
    expect(shown(el, kind)).toEqual(marks);
    expect(said(el, kind)).toEqual(words);
    // the class rides with the attribute — one owner, never one without the other
    expect([...el.querySelectorAll('.vzf-hovered')]).toEqual([...el.querySelectorAll('[data-hovered]')]);
  });

  it.each([
    ['scatter', ['vzf-dot']],
    ['line', ['vzf-line-path', 'vzf-line-dot']],
    ['bars', ['vzf-barrect']],
    ['hist', ['vzf-histbar']],
  ] as const)('%s: null, [] and ids no mark holds all draw the markup of null, to the byte, and it is the 4.9.0 markup', async (kind, classes) => {
    const { el, paint } = await drawn(kind, typed, null);
    const none = el.innerHTML;
    // the marks wear exactly the classes they wore before hover existed, and no name mentions it
    // (the whole markup of these views under null was compared with 4.9.0's byte for byte when this was built)
    expect(new Set([...el.querySelectorAll(DRAWN[kind])].map((m) => m.getAttribute('class')))).toEqual(new Set(classes));
    expect(el.querySelectorAll('[data-hovered]')).toHaveLength(0);
    expect(said(el, kind).every((words) => words === '')).toBe(true);
    for (const keys of [[], ['nobody'], null]) {
      paint(keys);
      expect(el.innerHTML).toBe(none);
    }
  });

  it.each(['scatter', 'line', 'bars', 'hist'] as const)('%s: a hovered mark moves and resizes nothing', async (kind) => {
    const geometry = (el: HTMLElement): string[] => [...el.querySelectorAll('svg *')].map((m) => ['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'd'].map((a) => m.getAttribute(a)).join(','));
    const { el, paint } = await drawn(kind, typed, null);
    const before = geometry(el);
    paint(['r1', 'r2', 'r3', 'r4', 'r5', 'r6']);
    expect(el.querySelectorAll('[data-hovered="all"]').length).toBeGreaterThan(0);
    expect(geometry(el)).toEqual(before);
  });
});

describe.each([
  ['untyped inline rows', false],
  ['rows with declared column types', true],
] as const)('outbound: the pointer and the keyboard say a mark’s row ids — %s', (_name, typed) => {
  it.each([
    ['scatter', 'circle.vzf-dot', 3, ['r4']],
    ['line', 'circle.vzf-line-dot', 0, ['r1', 'r2']],
    ['line', 'path.vzf-line-path', 1, ['r4', 'r6', 'r5']],
    ['bars', '.vzf-barrect', 0, ['r1', 'r2', 'r3']],
    ['bars', '.vzf-mark-hit', 1, ['r4', 'r5']],
    ['hist', '.vzf-hist-hit', 2, ['r5', 'r6']],
  ] as const)('%s: pointer enter on %s #%i says its ids, leave says null', async (kind, selector, index, ids) => {
    const { el, callbacks } = await drawn(kind, typed, null);
    const target = el.querySelectorAll(selector)[index]!;
    fireEvent.pointerEnter(target);
    expect(callbacks.hover.mock.calls).toEqual([[ids]]);
    fireEvent.pointerLeave(target);
    expect(callbacks.hover.mock.calls).toEqual([[ids], [null]]);
    // and it emitted nothing: a hover is not a gesture on the recording rail
    expect(callbacks.emit).not.toHaveBeenCalled();
  });

  it.each([
    ['bars', '.vzf-barrect', 2, ['r6']],
    ['hist', '.vzf-hist-hit', 0, ['r1', 'r2']],
    ['line', 'g.vzf-line-series[role="button"]', 0, ['r1', 'r2', 'r3']],
  ] as const)('%s: keyboard focus on %s #%i says its ids, blur says null', async (kind, selector, index, ids) => {
    const { el, callbacks } = await drawn(kind, typed, null);
    const target = el.querySelectorAll(selector)[index]!;
    expect(target.getAttribute('tabindex')).toBe('0');
    fireEvent.focus(target);
    expect(callbacks.hover.mock.calls).toEqual([[ids]]);
    fireEvent.blur(target);
    expect(callbacks.hover.mock.calls).toEqual([[ids], [null]]);
  });

  it.each([
    ['scatter', 'circle.vzf-dot'],
    ['line', 'circle.vzf-line-dot'],
    ['bars', '.vzf-barrect'],
    ['hist', '.vzf-hist-hit'],
  ] as const)('%s: a touch pointer says nothing — the tap is the selection', async (kind, selector) => {
    const { el, callbacks } = await drawn(kind, typed, null);
    const target = el.querySelector(selector)!;
    fireEvent.pointerEnter(target, { pointerType: 'touch' });
    fireEvent.pointerLeave(target, { pointerType: 'touch' });
    expect(callbacks.hover).not.toHaveBeenCalled();
  });

  it.each([
    // the row's id field is gone (scatter, line) / the aggregate lists no ids (bars, hist)
    ['scatter', 'circle.vzf-dot', (rows: readonly RenderRow[]) => rows.map(({ id: _id, ...rest }) => rest)],
    ['line', 'circle.vzf-line-dot', (rows: readonly RenderRow[]) => rows.map(({ id: _id, ...rest }) => rest)],
    ['bars', '.vzf-barrect', (rows: readonly RenderRow[]) => rows.map(({ rowIds: _ids, ...rest }) => rest)],
    ['hist', '.vzf-hist-hit', (rows: readonly RenderRow[]) => rows.map((r) => ({ ...r, rowIds: 'r1' }))],
  ] as const)('%s: a mark whose row names no id says nothing and is never drawn hovered', async (kind, selector, strip) => {
    const { el, callbacks } = await drawn(kind, typed, ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], strip);
    expect(el.querySelectorAll('[data-hovered]')).toHaveLength(0);
    const target = el.querySelector(selector)!;
    fireEvent.pointerEnter(target);
    fireEvent.focus(target);
    expect(callbacks.hover).not.toHaveBeenCalled();
  });
});

describe.each([
  ['untyped inline rows', false],
  ['rows with declared column types', true],
] as const)('the frame: every layer reads the one hover and speaks through its own bundle — %s', (_name, typed) => {
  it('a point layer and a line layer', async () => {
    const { session, store } = await openDashboard(typed);
    const { layers, frame } = await stackState(session, store);
    const view = spies();
    const own = { pts: spies(), trend: spies() };
    const { el, mounted } = mount(layeredRenderer({ layers: { pts: { kind: 'point' }, trend: { kind: 'line' } } }), 'stack', view, own);
    const paint = (keys: readonly string[] | null): void => mounted.update(stateOf('stack', [], {}, keys, { layers, frame }));
    paint(null);
    expect(el.querySelector('.vzf-chart-refusal')).toBeNull();
    expect(el.querySelectorAll('[data-hovered]')).toHaveLength(0);
    paint(['r1']);
    // the point of r1, the line's dot at t 0 (r1 and r2 — one of two) and the line's one path
    expect([...el.querySelectorAll('[data-hovered]')].map((m) => `${m.getAttribute('class')}:${m.getAttribute('data-hovered')}`)).toEqual([
      'vzf-dot vzf-hovered:all',
      'vzf-line-path vzf-hovered:some',
      'vzf-line-dot vzf-hovered:some',
    ]);
    fireEvent.pointerEnter(el.querySelectorAll('circle.vzf-dot')[4]!);
    fireEvent.pointerLeave(el.querySelectorAll('circle.vzf-dot')[4]!);
    fireEvent.pointerEnter(el.querySelector('path.vzf-line-path')!);
    expect(own.pts.hover.mock.calls).toEqual([[['r5']], [null]]);
    expect(own.trend.hover.mock.calls).toEqual([[['r1', 'r2', 'r3', 'r4', 'r6', 'r5']]]);
    expect(view.hover).not.toHaveBeenCalled();
  });

  it.each([
    ['bars', 'bar', '.vzf-barrect', ['rect:some', 'rect:-', 'rect:-'], ['r1', 'r2', 'r3']],
    ['hist', 'histogram', '.vzf-hist-hit', ['rect:some', 'rect:-', 'rect:-'], ['r1', 'r2']],
  ] as const)('one %s layer', async (kind, chartKind, target, marks, ids) => {
    const { session } = await openDashboard(typed);
    const rows = (await viewRows(session))[kind];
    const own = { only: spies() };
    const { el, mounted } = mount(layeredRenderer({ layers: { only: { kind: chartKind } } }), kind, spies(), own);
    mounted.update(stateOf(kind, [], {}, ['r1'], { layers: [{ layerId: 'only', table: 'd', rows, encodings: ENCODINGS[kind] }] }));
    expect(shown(el, kind)).toEqual(marks);
    fireEvent.focus(el.querySelector(target)!);
    expect(own.only.hover.mock.calls).toEqual([[ids]]);
  });
});
