/**
 * The door's rules for a window, without a session (`./windowAsk.ts`). The
 * session-level table is `./viewWindow.session.test.ts`; this covers the cases
 * a built dashboard cannot reach (a bound column the table lacks, a column of
 * unknown type) and pins what an accepted ask becomes.
 */
import { describe, expect, it } from 'vitest';
import type { ColumnType } from '../data/types.js';
import { judgeWindowAsk, type WindowContext } from './windowAsk.js';

const types: Record<string, ColumnType> = { price: 'number', day: 'date', category: 'string', flag: 'boolean', blank: 'unknown' };
const ctx = (over: Partial<WindowContext> = {}): WindowContext => ({
  viewId: 'v',
  chartKind: 'point',
  bindings: { x: 'price', y: 'day' },
  typeOf: (field) => types[field],
  ...over,
});

describe('judgeWindowAsk', () => {
  it('turns an accepted ask into stored entries, keeping null as a reset', () => {
    expect(judgeWindowAsk({ x: [1, 2], y: null }, ctx())).toEqual({ set: { x: { field: 'price', lo: 1, hi: 2 }, y: null } });
    expect(judgeWindowAsk({ y: ['2020-01-01', '2020-02-01'] }, ctx())).toEqual({ set: { y: { field: 'day', lo: '2020-01-01', hi: '2020-02-01' } } });
  });

  it.each([
    ['null', null, 'a window names x and/or y'],
    ['a string', 'x', 'a window names x and/or y'],
    ['a channel bound to a column the table lacks', { x: [1, 2] }, 'the type of "gone" on x is not known', { bindings: { x: 'gone' } }],
    ['a column of unknown type', { x: [1, 2] }, 'the type of "blank" on x is not known', { bindings: { x: 'blank' } }],
    ['a string column, naming the repair for date strings', { x: [1, 2] }, "is a string column: a window is on a number or a date column, and a category axis has no window (a column of date strings is a date column once the table declares its type 'date')", { bindings: { x: 'category' } }],
    ['a boolean column', { x: [1, 2] }, '"flag" on x is a boolean column: a window is on a number or a date column, and a category axis has no window', { bindings: { x: 'flag' } }],
    ['bounds that are not an array', { x: '1,2' }, 'the x window is [lo, hi]'],
    ['a view with no kind and nothing bound', { y: [1, 2] }, 'shows no column on y', { chartKind: undefined, bindings: {} }],
  ] as const)('refuses %s', (_name, ask, detail, over?: Partial<WindowContext>) => {
    const judged = judgeWindowAsk(ask, ctx(over));
    expect('refusal' in judged && judged.refusal).toContain(detail);
  });

  it('names the channel or the column it refuses', () => {
    expect(judgeWindowAsk({ size: [1, 2] }, ctx())).toEqual(expect.objectContaining({ target: 'size' }));
    expect(judgeWindowAsk({ x: [2, 1] }, ctx())).toEqual(expect.objectContaining({ target: 'price' }));
  });
});
