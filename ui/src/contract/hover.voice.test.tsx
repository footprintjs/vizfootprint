// @vitest-environment jsdom
/**
 * NO HOVER LEFT STANDING, AND NONE FROM A TAP — the outbound half through the
 * real path (the session's rows, the host's aggregates, the renderer factory,
 * `mounted.update` and `mounted.unmount`). The chart's one voice is
 * `charts/hover/voice.ts`.
 *
 * | case                                                          | before                       | after                                            |
 * |---------------------------------------------------------------|------------------------------|--------------------------------------------------|
 * | hover a mark, update the rows so it is gone, unmount          | only `hover(ids)` was sent   | `hover(ids)`, then `hover(null)` once            |
 * | hover a mark, unmount                                         | only `hover(ids)` was sent   | `hover(ids)`, then `hover(null)`                 |
 * | hover a mark, update the rows so it stays                     | `hover(ids)`                 | `hover(ids)` and nothing more                    |
 * | hover a mark, update its rows while the pointer stays         | `hover(null)` (b3e7776)      | `hover(its new ids)`                             |
 * | a tap on a focused bar, then Tab to the next bar              | nothing (b3e7776)            | the next bar's ids                               |
 * | a touch tap that focuses a mark                               | `hover(ids)` from the focus  | nothing                                          |
 * | the pointer leaves A while B has keyboard focus               | `hover(null)`                | `hover(B's ids)`                                 |
 *
 * Every case runs on untyped inline rows and on rows with declared column types.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { drawn } from './hover.coverage.helpers.js';
import type { RenderRow } from './types.js';

polyfillPointerEvent();
afterEach(() => {
  document.body.replaceChildren();
});

type Edit = (rows: readonly RenderRow[]) => readonly RenderRow[];
const without = (field: string, value: unknown): Edit => (rows) => rows.filter((r) => r[field] !== value);

describe.each([
  ['untyped inline rows', false],
  ['rows with declared column types', true],
] as const)('no hover is left standing — %s', (_name, typed) => {
  it.each([
    ['scatter', 'circle.vzf-dot', 3, ['r4'], without('id', 'r4')],
    ['line', 'circle.vzf-line-dot', 0, ['r1', 'r2'], (rows: readonly RenderRow[]) => rows.filter((r) => r['id'] !== 'r1' && r['id'] !== 'r2')],
    ['line', 'path.vzf-line-path', 1, ['r4', 'r6', 'r5'], without('s', 'b')],
    ['bars', '.vzf-barrect', 1, ['r4', 'r5'], without('region', 'West')],
    ['hist', '.vzf-hist-hit', 2, ['r5', 'r6'], (rows: readonly RenderRow[]) => rows.slice(0, 2)],
  ] as const)('%s: hover %s #%i, update the rows so it is gone, unmount: null once', async (kind, selector, index, ids, gone) => {
    const { el, callbacks, paint, mounted } = await drawn(kind, typed, null);
    fireEvent.pointerEnter(el.querySelectorAll(selector)[index]!);
    paint(['r1'], gone);
    // the null comes with the update that took the mark away, not with the unmount
    expect(callbacks.hover.mock.calls).toEqual([[ids], [null]]);
    mounted.unmount();
    expect(callbacks.hover.mock.calls).toEqual([[ids], [null]]);
  });

  it.each([
    ['line', 'circle.vzf-line-dot', 0, ['r1', 'r2'], without('id', 'r1'), ['r2']],
    ['line', 'path.vzf-line-path', 0, ['r1', 'r2', 'r3'], without('id', 'r3'), ['r1', 'r2']],
    ['bars', '.vzf-mark-hit', 0, ['r1', 'r2', 'r3'], (rows: readonly RenderRow[]) => rows.map((r, i) => (i === 0 ? { ...r, count: 2, rowIds: ['r2', 'r3'] } : r)), ['r2', 'r3']],
    ['hist', '.vzf-hist-hit', 2, ['r5', 'r6'], (rows: readonly RenderRow[]) => rows.map((r, i) => (i === 2 ? { ...r, rowIds: ['r6'] } : r)), ['r6']],
  ] as const)('%s: hover %s #%i, update its rows while the pointer stays: its new ids, not null', async (kind, selector, index, ids, edit, after) => {
    const { el, callbacks, paint } = await drawn(kind, typed, null);
    fireEvent.pointerEnter(el.querySelectorAll(selector)[index]!);
    paint(null, edit);
    expect(callbacks.hover.mock.calls).toEqual([[ids], [after]]);
  });

  it.each([
    ['scatter', 'circle.vzf-dot', 3, ['r4']],
    ['line', 'path.vzf-line-path', 0, ['r1', 'r2', 'r3']],
    ['bars', '.vzf-mark-hit', 0, ['r1', 'r2', 'r3']],
    ['hist', '.vzf-hist-hit', 0, ['r1', 'r2']],
  ] as const)('%s: hover %s #%i and unmount: null; an update that keeps the mark says nothing', async (kind, selector, index, ids) => {
    const { el, callbacks, paint, mounted } = await drawn(kind, typed, null);
    fireEvent.pointerEnter(el.querySelectorAll(selector)[index]!);
    paint(ids);
    expect(callbacks.hover.mock.calls).toEqual([[ids]]);
    mounted.unmount();
    expect(callbacks.hover.mock.calls).toEqual([[ids], [null]]);
  });

  it.each([
    ['bars', '.vzf-barrect', 0],
    ['hist', '.vzf-hist-hit', 0],
    ['line', 'g.vzf-line-series[role="button"]', 0],
  ] as const)('%s: a touch tap that focuses %s #%i says nothing', async (kind, selector, index) => {
    const { el, callbacks, mounted } = await drawn(kind, typed, null);
    const target = el.querySelectorAll(selector)[index]!;
    // a tap: the pointer enters, presses and leaves, and only then does focus land
    fireEvent.pointerEnter(target, { pointerType: 'touch' });
    fireEvent.pointerDown(target, { pointerType: 'touch' });
    fireEvent.pointerLeave(target, { pointerType: 'touch' });
    fireEvent.focus(target);
    mounted.unmount();
    expect(callbacks.hover).not.toHaveBeenCalled();
  });

  it('bars: a tap on a bar that already has focus, then Tab to the next: the next bar speaks', async () => {
    const { el, callbacks } = await drawn('bars', typed, null);
    const bars = el.querySelectorAll('.vzf-barrect');
    fireEvent.focus(bars[0]!);
    fireEvent.pointerDown(bars[0]!, { pointerType: 'touch' });
    fireEvent.keyDown(bars[0]!, { key: 'Tab' });
    fireEvent.blur(bars[0]!);
    fireEvent.focus(bars[1]!);
    expect(callbacks.hover.mock.calls).toEqual([[['r1', 'r2', 'r3']], [null], [['r4', 'r5']]]);
  });

  it.each([
    ['bars', '.vzf-barrect', 2, ['r6'], 0, ['r1', 'r2', 'r3']],
    ['hist', '.vzf-hist-hit', 0, ['r1', 'r2'], 2, ['r5', 'r6']],
  ] as const)('%s: the pointer leaving A while B has focus says B, not null', async (kind, selector, focused, focusIds, pointed, pointIds) => {
    const { el, callbacks } = await drawn(kind, typed, null);
    const marks = el.querySelectorAll(selector);
    fireEvent.focus(marks[focused]!);
    fireEvent.pointerEnter(marks[pointed]!);
    fireEvent.pointerLeave(marks[pointed]!);
    expect(callbacks.hover.mock.calls).toEqual([[focusIds], [pointIds], [focusIds]]);
    fireEvent.blur(marks[focused]!);
    expect(callbacks.hover.mock.calls.at(-1)).toEqual([null]);
  });
});
