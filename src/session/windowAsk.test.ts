/**
 * The door's rules for a window, without a session (`./windowAsk.ts`). The
 * session-level table is `./viewWindow.session.test.ts`; this covers the cases
 * a built dashboard cannot reach (a bound column the table lacks, a column of
 * unknown type) and pins what an accepted ask becomes.
 */
import { describe, expect, it } from 'vitest';
import type { ColumnType } from '../data/types.js';
import { encodeWindow } from './viewWindow.js';
import { askOfRecorded, judgeWindowAsk, readWindowAsk, windowOfView, type WindowContext } from './windowAsk.js';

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
    ['bounds that are not an array', { x: '1,2' }, 'the x window is not a list (it is text)'],
    ['one bound', { x: [1] }, 'the x window is [lo, hi], or null to show the whole x range'],
    ['three bounds', { x: [1, 2, 3] }, 'the x window holds 3 bounds — at most 2'],
    ['an empty ask', {}, 'a window names at least one channel: x or y'],
    ['a key a window does not have', { x: [1, 2], color: [1, 2] }, 'the window holds a key a window does not have: "color"'],
    ['a reset of a channel the view cannot have a window on', { y: null }, 'a bar is read from zero', { chartKind: 'bar', bindings: { x: 'category', y: 'price' } }],
    ['a view with no kind and nothing bound', { y: [1, 2] }, 'shows no column on y', { chartKind: undefined, bindings: {} }],
  ] as const)('refuses %s', (_name, ask, detail, over?: Partial<WindowContext>) => {
    const judged = judgeWindowAsk(ask, ctx(over));
    expect('refusal' in judged && judged.refusal).toContain(detail);
  });

  it('names the channel or the column it refuses', () => {
    expect(judgeWindowAsk({ size: [1, 2] }, ctx())).toEqual(expect.objectContaining({ target: 'window' }));
    expect(judgeWindowAsk({ x: [2, 1] }, ctx())).toEqual(expect.objectContaining({ target: 'price' }));
  });
});

describe('readWindowAsk — the ask is read once, as data (V2)', () => {
  it('refuses a getter without calling it, so nothing is judged twice', () => {
    let calls = 0;
    const ask = Object.defineProperty({}, 'x', { enumerable: true, get: () => (calls += 1, [1, 2]) });
    expect(readWindowAsk(ask)).toEqual({ refusal: expect.stringContaining('the window.x is a getter, not a value — it is read as data'), target: 'window' });
    expect(calls).toBe(0);
  });
  it('refuses a getter on a bound', () => {
    const pair = [1, 2];
    Object.defineProperty(pair, 1, { get: () => 2 });
    expect(readWindowAsk({ x: pair })).toEqual(expect.objectContaining({ refusal: expect.stringContaining('window.x[1] is a getter') }));
  });
  it('refuses a Proxy that throws, in a sentence', () => {
    const hostile = new Proxy({}, { ownKeys: () => { throw new Error('no'); } });
    expect(readWindowAsk(hostile)).toEqual(expect.objectContaining({ refusal: expect.stringContaining('the window could not be read: reading it threw') }));
  });
  it('judges and stores the one copy a changing Proxy gave, never a second answer', () => {
    let reads = 0;
    const live = [1, 2];
    const changing = new Proxy({ x: live }, {
      getOwnPropertyDescriptor(target, key) {
        reads += 1;
        return reads === 1 ? Reflect.getOwnPropertyDescriptor(target, key) : { value: ['a', 'b'], writable: true, enumerable: true, configurable: true };
      },
    });
    const judged = judgeWindowAsk(changing, ctx());
    expect(judged).toEqual({ set: { x: { field: 'price', lo: 1, hi: 2 } } });
    live[0] = 99; // the caller's list changing afterwards reaches nothing stored
    expect(judged).toEqual({ set: { x: { field: 'price', lo: 1, hi: 2 } } });
  });
});

describe('windowOfView — the read side runs the same rules', () => {
  const pointCtx = ctx({ bindings: { x: 'price', y: 'day' } });
  it('serves nothing when nothing is stored, and an empty stored window as none', () => {
    expect(windowOfView(undefined, pointCtx)).toEqual({});
    expect(windowOfView('{}', pointCtx)).toEqual({});
  });
  it('serves a channel the rules accept while it shows the column it was set on', () => {
    const stored = encodeWindow({ x: { field: 'price', lo: 60, hi: 80 }, y: { field: 'day', lo: '2024-01-01T06:00', hi: '2024-02-01' } });
    expect(windowOfView(stored, pointCtx)).toEqual({ window: { x: [60, 80], y: ['2024-01-01T06:00', '2024-02-01'] } });
  });
  it('does not lay a range of one column over another, and says so', () => {
    const stored = encodeWindow({ x: { field: 'price', lo: 60, hi: 80 }, y: { field: 'day', lo: '2024-01-01', hi: '2024-02-01' } });
    expect(windowOfView(stored, ctx({ bindings: { x: 'weight', y: 'day' } }))).toEqual({
      window: { y: ['2024-01-01', '2024-02-01'] },
      windowNote: 'the x window was set on "price"; x shows "weight" now, so it is not applied',
    });
    expect(windowOfView(stored, ctx({ bindings: {} }))).toEqual({
      windowNote: 'the x window was set on "price"; x shows no column now, so it is not applied; the y window was set on "day"; y shows no column now, so it is not applied',
    });
  });
  it.each([
    ['a y window on a bar', { y: { field: 'price', lo: 1, hi: 2 } }, { chartKind: 'bar', bindings: { x: 'category', y: 'price' } }, 'a bar is read from zero'],
    ['numbers on a date column', { y: { field: 'day', lo: 1, hi: 2 } }, {}, 'the y window on "day" takes two dates'],
    ['dates on a number column', { x: { field: 'price', lo: '2024-01-01', hi: '2024-02-01' } }, {}, 'the x window on "price" takes two finite numbers'],
    ['a layered view', { x: { field: 'price', lo: 1, hi: 2 } }, { layered: true }, 'is drawn in layers'],
  ] as const)('never serves %s as a window: whole range plus a note', (_name, stored, over: Partial<WindowContext>, detail) => {
    const served = windowOfView(encodeWindow(stored), ctx(over));
    expect(served.window).toBeUndefined();
    expect(served.windowNote).toContain('recorded for this view is not one it can take');
    expect(served.windowNote).toContain(detail);
  });
  it('serves an unreadable stored value as no window plus a note', () => {
    expect(windowOfView('zoomed', pointCtx)).toEqual({ windowNote: 'a window is recorded for this view that this version cannot read, so the view shows its whole range' });
  });
});

describe('askOfRecorded — a recorded window, asked again through the door', () => {
  const bindings = { x: 'price', y: 'day' };
  const recorded = encodeWindow({ x: { field: 'price', lo: 1, hi: 2 } });
  it('asks the recorded channels, and resets a channel the target holds that the record does not', () => {
    expect(askOfRecorded(recorded, undefined, bindings)).toEqual({ ask: { x: [1, 2] } });
    const held = encodeWindow({ y: { field: 'day', lo: '2024-01-01', hi: '2024-02-01' } });
    expect(askOfRecorded(recorded, held, bindings)).toEqual({ ask: { x: [1, 2], y: null } });
  });
  it('asks nothing for an empty record where nothing is held', () => {
    expect(askOfRecorded('{}', undefined, bindings)).toEqual({});
  });
  it('refuses a record set on another column, and one it cannot read', () => {
    expect(askOfRecorded(recorded, undefined, { x: 'weight' })).toEqual({ refusal: 'the x window in this step was set on "price"; x shows "weight" here, so it cannot be brought over', target: 'price' });
    expect(askOfRecorded(recorded, undefined, {})).toEqual(expect.objectContaining({ refusal: expect.stringContaining('x shows no column here') }));
    expect(askOfRecorded('zoomed', undefined, bindings)).toEqual(expect.objectContaining({ refusal: expect.stringContaining('cannot be brought over') }));
  });
});
