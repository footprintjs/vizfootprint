// @vitest-environment jsdom
/**
 * KNOWN LIMITS, PINNED. Each test here asserts what the library does today
 * where it is known to fall short, so the day it is fixed a test says so and
 * the README's words are changed with it.
 *
 * The one limit pinned here is FIXED: a pressed bin used to select [x0, x1],
 * both ends kept, so it also took the rows on its top edge, which the next bar
 * counts. A press now leaves that edge out ({ exclusive: x1 }), the last bar
 * stays closed, and the rows it selects are the rows the bar counts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { clauseFromWire, matchesClause } from 'vizfootprint/data';
import type { ChartEmission } from 'vizfootprint/selection';
import { VizHistogram, hoverPort } from '../../charts/index.js';
import { polyfillPointerEvent } from '../pointerEvent.coverage.helpers.js';
import { keepPredicate, selectionForView } from '../selection.js';
import { histogramMarks } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

/** Press every bar of a histogram drawn from its marks; hand back what each press recorded. */
function pressEach(marks: ReturnType<typeof histogramMarks>['marks']): unknown[] {
  const emitted: ChartEmission[] = [];
  const { container } = render(<VizHistogram data={marks} field="v" onEmit={(e) => emitted.push(e)} />);
  const hits = [...container.querySelectorAll<HTMLElement>('.vzf-hist-hit')];
  expect(hits).toHaveLength(marks.length);
  const pressed = hits.map((hit) => {
    fireEvent.keyDown(hit, { key: 'Enter' });
    return emitted.at(-1)!.rawValue;
  });
  cleanup();
  return pressed;
}

describe('fixed (was a known limit): a pressed bin selects what it counts', () => {
  it('rows 0, 5, 10 in two bins: the first bar counts 1 row, lights 1 on hover, and its press selects 1', () => {
    const rows = [
      { id: 'r0', v: 0 },
      { id: 'r1', v: 5 },
      { id: 'r2', v: 10 },
    ];
    const { marks } = histogramMarks({ rows, encodings: { x: 'v' }, buckets: 2 });
    expect(marks.map((m) => [m.x0, m.x1, m.count, m.rowIds])).toEqual([
      [0, 5, 1, ['r0']],
      [5, 10, 2, ['r1', 'r2']],
    ]);
    const say = vi.fn();
    const emitted: ChartEmission[] = [];
    const { container } = render(<VizHistogram data={marks} field="v" hover={hoverPort(null, say)} onEmit={(e) => emitted.push(e)} />);
    // the first bin's hit area: what a pointer hovers and a press lands
    const first = container.querySelectorAll<HTMLElement>('.vzf-hist-hit')[0]!;
    fireEvent.pointerEnter(first, { pointerType: 'mouse' });
    expect(say.mock.calls.at(-1)).toEqual([['r0']]);
    fireEvent.keyDown(first, { key: 'Enter' });
    expect(emitted.at(-1)).toEqual({ rawValue: [0, { exclusive: 5 }], encoding: { kind: 'interval', field: 'v' } });
    const clause = clauseFromWire('interval', 'v', emitted.at(-1)!.rawValue);
    expect(rows.filter((row) => matchesClause(row, clause)).map((row) => row.id)).toEqual(['r0']);
  });

  it('generated whole numbers: each bar\'s mark row ids are the rows a press on that bar keeps (300 seeds)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      let state = seed;
      const next = (): number => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const span = 1 + Math.floor(next() * 40);
      const rows = Array.from({ length: 1 + Math.floor(next() * 30) }, (_, i) => ({ id: `r${String(i)}`, v: Math.floor(next() * span) - 20 }));
      const { marks } = histogramMarks({ rows, encodings: { x: 'v' }, buckets: 1 + Math.floor(next() * 8) });
      pressEach(marks).forEach((rawValue, i) => {
        const keep = keepPredicate(selectionForView([{ viewId: 'other', field: 'v', kind: 'interval', value: rawValue }], 'histogram'));
        const kept = rows.filter(keep).map((row) => row.id);
        expect(kept, `seed ${String(seed)}, bar ${String(i)} of ${String(marks.length)}: ${JSON.stringify(rawValue)}`).toEqual(marks[i]!.rowIds);
      });
    }
  });
});
