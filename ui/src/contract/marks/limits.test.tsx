// @vitest-environment jsdom
/**
 * KNOWN LIMITS, PINNED. Each test here asserts what the library does today
 * where it is known to fall short, so the day it is fixed a test says so and
 * the README's words are changed with it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { clauseFromWire, matchesClause } from 'vizfootprint/data';
import type { ChartEmission } from 'vizfootprint/selection';
import { VizHistogram, hoverPort } from '../../charts/index.js';
import { polyfillPointerEvent } from '../pointerEvent.coverage.helpers.js';
import { histogramMarks } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

describe('known limit: a pressed bin selects [x0, x1], both ends kept', () => {
  // THIS FLIPS when the session holds an interval with an open end: the press should then select
  // what the bin counts (1 row), and this test, the bins README and the marks README change together.
  it('rows 0, 5, 10 in two bins: the first bar counts 1 row and lights 1 on hover, and its press selects 2', () => {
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
    expect(emitted.at(-1)).toEqual({ rawValue: [0, 5], encoding: { kind: 'interval', field: 'v' } });
    const clause = clauseFromWire('interval', 'v', emitted.at(-1)!.rawValue);
    expect(rows.filter((row) => matchesClause(row, clause)).map((row) => row.id)).toEqual(['r0', 'r1']);
  });
});
