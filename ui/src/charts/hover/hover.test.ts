/**
 * The one owner of "is this mark hovered", table by table. What a chart SAYS
 * (`voice.ts`) is in `voice.test.tsx`; the renderers' own cases (both
 * directions, every chart, the frame, the session) are in
 * `../../contract/hover*.test.tsx`.
 *
 * | question                         | answer                                                                                 |
 * |----------------------------------|----------------------------------------------------------------------------------------|
 * | a mark whose rows are other marks' rows (a series) | the sum of its hovered parts' answers is the one rule's answer over all its rows |
 * | which cell is a row id           | text as it is; a finite number as its shortest decimal (`1` is `'1'`, `'01'` is not); nothing else |
 * | which rows an aggregate lists    | one entry per listed row, in the order sent; an entry that names no row is a row with no id |
 * | the host's ids                   | each read once by the same rule: the number `1` hovers the row `'1'`; an entry naming no row is left out |
 * | the host sent `null` or `[]`     | nothing is hovered                                                                     |
 * | a mark's hovered count           | its ROWS whose id the host hovers — two rows sharing an id are two                      |
 * | a mark's row count               | the larger of the rows listed and the count it was drawn from — a count only when it is a whole number ≥ 0 (not NaN, Infinity, 2.5, -3) |
 * | look                             | none / `all` (every row) / `some` (fewer, or a row with no id, or unlisted rows)        |
 * | words                            | none / `hovered` / `all N rows hovered` / `K of N rows hovered` / `at least K of N …`    |
 * | a name built elsewhere           | `… — <words>` when hovered and named; otherwise the props as they were                  |
 * | a row hovered only IN PART (it stands for more rows than the hover holds) | counted hovered; the mark `some`, never `all`; words "hovered only in part" / "…, K of them only in part" |
 * | which ids a table's hover lights | whole ids (`hoverOn`) apart from the ids lit in part (`partlyOn`); the port carries both; a host's `RenderState` gets `hover` + `hoverPartly` (`renderHoverOn`) |
 */
import { describe, expect, it, vi } from 'vitest';
import { distinctIds, hoverAttrs, hoverClass, hoverOn, hoverPort, hoverPortOn, hoverWords, joinedHover, markHover, namedWithHover, partlyOn, renderHoverOn, rowIdOf, rowIdsOf, wholeHover } from './index.js';

describe('row ids', () => {
  it.each([
    ['r1', 'r1'],
    ['', ''],
    ['01', '01'],
    // a number is its shortest decimal (`rowIdText`): 1 and '1' are one row, '01' another
    [1, '1'],
    [-7, '-7'],
    [-0, '0'],
    [2.5, '2.5'],
    [Number.MAX_SAFE_INTEGER, '9007199254740991'],
    // past 2^53 - 1 a number may be two ids made one: no row
    [Number.MAX_SAFE_INTEGER + 1, undefined],
    [1e21, undefined],
    [Number.NaN, undefined],
    [Infinity, undefined],
    [true, undefined],
    [null, undefined],
    [undefined, undefined],
    [{ id: 'r1' }, undefined],
  ])('rowIdOf(%j) is %j', (cell, id) => {
    expect(rowIdOf(cell)).toBe(id);
  });

  it('a bigint is its decimal, the row its number and its text name', () => {
    expect(rowIdOf(12n)).toBe('12');
    expect(rowIdOf(9007199254740993n)).toBe('9007199254740993');
  });

  it('a host hovering integer ids lights the rows its marks name by their text; an id past 2^53 - 1 lights none', () => {
    const port = hoverPort([101, -7, -0, 9007199254740992] as unknown as string[]);
    expect([...port.hovered!]).toEqual(['101', '-7', '0']);
    expect(markHover(port, rowIdsOf([-7, 9007199254740992, 0]))).toMatchObject({ hovered: 2, rows: 3 });
  });

  it.each([
    [['r1', 'r2', 'r1', 3, null], ['r1', 'r2', 'r1', '3', undefined]],
    [[1, '1'], ['1', '1']],
    [[], []],
    ['r1', []],
    [undefined, []],
    [{ 0: 'r1', length: 1 }, []],
  ])('rowIdsOf(%j) is %j — one entry per row', (cell, ids) => {
    expect(rowIdsOf(cell)).toEqual(ids);
  });

  it('distinctIds keeps the first of each and skips a missing one', () => {
    expect(distinctIds(['b', undefined, 'a', 'b'])).toEqual(['b', 'a']);
  });
});

describe('is this mark hovered', () => {
  it.each([[null], [[]]] as const)('the host sent %j: nothing is hovered', (keys) => {
    expect(hoverPort(keys).hovered).toBeNull();
    expect(markHover(hoverPort(keys), ['r1'])).toEqual({ ids: ['r1'], hovered: 0, rows: 1, listed: true });
  });

  it("the host's ids are read once by the row-id rule: a number hovers its text's row, an entry that names no row is left out", () => {
    const keys = [1, '01', Number.NaN, null, { id: 'r1' }] as unknown as readonly string[];
    expect([...hoverPort(keys, undefined, [2.5] as unknown as readonly string[]).hovered!]).toEqual(['1', '01']);
    expect([...hoverPort(keys, undefined, [2.5] as unknown as readonly string[]).partly!]).toEqual(['2.5']);
    expect(markHover(hoverPort(keys), [rowIdOf(1), rowIdOf('1'), rowIdOf(1.0), rowIdOf('1.0')])).toEqual({ ids: ['1', '1.0'], hovered: 3, rows: 4, listed: true });
    // nothing named a row: nothing is hovered, and no part is
    const none = hoverPort([Number.NaN, true] as unknown as readonly string[], undefined, [null] as unknown as readonly string[]);
    expect(none.hovered).toBeNull();
    expect(none.partly).toBeUndefined();
  });

  it('a port carries its voice only when it was given one', () => {
    const say = vi.fn();
    expect(hoverPort(['r1'], say)).toEqual({ hovered: new Set(['r1']), say });
    expect(hoverPort(['r1'])).toEqual({ hovered: new Set(['r1']) });
  });

  it.each([
    // [hovered keys, the mark's rows, its count, hovered, class, attribute, words]
    [['r9'], ['r1'], 0, 0, '', {}, undefined],
    [['r1'], ['r1'], 0, 1, ' vzf-hovered', { 'data-hovered': 'all' }, 'hovered'],
    [['r1', 'r2', 'r3'], ['r1', 'r2', 'r3'], 3, 3, ' vzf-hovered', { 'data-hovered': 'all' }, 'all 3 rows hovered'],
    [['r2'], ['r1', 'r2', 'r3'], 3, 1, ' vzf-hovered', { 'data-hovered': 'some' }, '1 of 3 rows hovered'],
    // two rows that share an id are two rows
    [['a'], ['a', 'a'], 0, 2, ' vzf-hovered', { 'data-hovered': 'all' }, 'all 2 rows hovered'],
    [['a'], ['a', 'a', 'b'], 0, 2, ' vzf-hovered', { 'data-hovered': 'some' }, '2 of 3 rows hovered'],
    // a row with no id can never be hovered, so its mark is never "all"
    [['a', 'b'], ['a', 'b', undefined], 0, 2, ' vzf-hovered', { 'data-hovered': 'some' }, '2 of 3 rows hovered'],
    // a bin of 14 rows that lists 2: it says only what its list shows
    [['r1', 'r2'], ['r1', 'r2'], 14, 2, ' vzf-hovered', { 'data-hovered': 'some' }, 'at least 2 of 14 rows hovered'],
    // a count that is not a count (not a whole number from zero up) is no count: the list alone speaks
    [['r1', 'r2'], ['r1', 'r2', 'r3'], Number.NaN, 2, ' vzf-hovered', { 'data-hovered': 'some' }, '2 of 3 rows hovered'],
    [['r1', 'r2'], ['r1', 'r2', 'r3'], Number.POSITIVE_INFINITY, 2, ' vzf-hovered', { 'data-hovered': 'some' }, '2 of 3 rows hovered'],
    [['r1', 'r2'], ['r1', 'r2', 'r3'], 2.5, 2, ' vzf-hovered', { 'data-hovered': 'some' }, '2 of 3 rows hovered'],
    [['r1', 'r2'], ['r1', 'r2'], 14.5, 2, ' vzf-hovered', { 'data-hovered': 'all' }, 'all 2 rows hovered'],
    [['r1', 'r2'], ['r1', 'r2'], -3, 2, ' vzf-hovered', { 'data-hovered': 'all' }, 'all 2 rows hovered'],
    // a count below the list is no smaller than the list
    [['r1', 'r2'], ['r1', 'r2'], 1, 2, ' vzf-hovered', { 'data-hovered': 'all' }, 'all 2 rows hovered'],
  ] as const)('hover %j over a mark of rows %j counting %i', (keys, rowIds, rows, count, cls, attrs, words) => {
    const h = markHover(hoverPort(keys), rowIds, rows);
    expect(h.hovered).toBe(count);
    expect(hoverClass(h)).toBe(cls);
    expect(hoverAttrs(h)).toEqual(attrs);
    expect(hoverWords(h)).toBe(words);
  });

  it('no port and no rows are no hover', () => {
    expect(markHover(undefined, ['r1'])).toEqual({ ids: ['r1'], hovered: 0, rows: 1, listed: true });
    expect(markHover(hoverPort(['r1']))).toEqual({ ids: [], hovered: 0, rows: 0, listed: true });
  });

  it('a name built elsewhere gains the words only when it is hovered and named', () => {
    const some = markHover(hoverPort(['a']), ['a', 'b']);
    const none = markHover(hoverPort(['z']), ['a', 'b']);
    const named = { role: 'button', 'aria-label': 'Select series x' };
    expect(namedWithHover(named, some)).toEqual({ role: 'button', 'aria-label': 'Select series x — 1 of 2 rows hovered' });
    expect(namedWithHover(named, none)).toBe(named);
    expect(namedWithHover({ className: 'g' }, some)).toEqual({ className: 'g' });
    expect(namedWithHover({ 'aria-label': 3 }, some)).toEqual({ 'aria-label': 3 });
  });
});

describe('a row hovered only in part — the one partial rule', () => {
  it.each([
    // [whole keys, partly keys, the mark's rows, hovered, partly, attribute, words]
    [[], ['poetry'], ['poetry'], 1, 1, { 'data-hovered': 'some' }, 'hovered only in part'],
    [['letters'], ['poetry'], ['poetry', 'letters'], 2, 1, { 'data-hovered': 'some' }, '2 of 2 rows hovered, 1 of them only in part'],
    [['letters'], ['poetry'], ['letters'], 1, undefined, { 'data-hovered': 'all' }, 'hovered'],
    [[], ['poetry', 'drama'], ['poetry', 'drama', 'letters'], 2, 2, { 'data-hovered': 'some' }, '2 of 3 rows hovered, 2 of them only in part'],
    // an id in both lists is in part: never claimed whole
    [['poetry'], ['poetry'], ['poetry'], 1, 1, { 'data-hovered': 'some' }, 'hovered only in part'],
  ] as const)('whole %j, in part %j over rows %j', (keys, partly, rowIds, count, inPart, attrs, words) => {
    const h = markHover(hoverPort(keys, undefined, partly), rowIds);
    expect(h.hovered).toBe(count);
    expect(h.partly).toBe(inPart);
    expect(hoverAttrs(h)).toEqual(attrs);
    expect(hoverWords(h)).toBe(words);
  });

  it.each([[undefined], [null], [[]]] as const)('in part %j is no part: the port is the one it always was', (partly) => {
    expect(hoverPort(['r1'], undefined, partly)).toEqual({ hovered: new Set(['r1']) });
  });

  const hover = { table: 'books', ids: ['b1'], related: [{ table: 'by_shelf', ids: ['poetry', 'letters'], partly: ['poetry'] }, { table: 'loans', ids: ['1'] }] };
  it.each([
    ['books', ['b1'], null],
    ['by_shelf', ['letters'], ['poetry']],
    ['loans', ['1'], null],
    ['authors', null, null],
    [undefined, null, null],
  ] as const)('on %s it lights %j wholly and %j in part', (table, whole, inPart) => {
    expect(hoverOn(hover, table)).toEqual(whole);
    expect(partlyOn(hover, table)).toEqual(inPart);
    // what a host pushes on RenderState: `hover` whole, `hoverPartly` only when any (protocol 2.2)
    expect(renderHoverOn(hover, table)).toEqual({ hover: whole, ...(inPart === null ? {} : { hoverPartly: inPart }) });
  });

  it('a view\'s port carries both, so its poetry bar is `some` and its letters bar `all`', () => {
    const port = hoverPortOn(hover, 'by_shelf');
    expect(hoverAttrs(markHover(port, ['poetry']))).toEqual({ 'data-hovered': 'some' });
    expect(hoverAttrs(markHover(port, ['letters']))).toEqual({ 'data-hovered': 'all' });
    expect(hoverOn(null, 'books')).toBeNull();
  });
});

describe("a mark whose rows are other marks' rows — `joinedHover`", () => {
  // a series of three points: two rows, one row, and a point that counts three rows and lists one
  const points: { ids: readonly (string | undefined)[]; n: number }[] = [{ ids: ['a', 'b'], n: 2 }, { ids: ['c'], n: 1 }, { ids: ['d'], n: 3 }];
  const all = points.flatMap((p) => p.ids);
  const rows = points.reduce((n, p) => n + p.n, 0);

  it.each([
    ['nothing hovered', hoverPort(null)],
    ['one row of one point', hoverPort(['b'])],
    ['rows of two points', hoverPort(['a', 'c'])],
    ['every listed row', hoverPort(['a', 'b', 'c', 'd'])],
    ['a row in part', hoverPort(['a'], undefined, ['c'])],
    ['rows in part only', hoverPort(null, undefined, ['a', 'd'])],
  ])('is the one rule over all its rows: %s', (_what, port) => {
    const whole = markHover(undefined, all, rows);
    // only the hovered parts are handed in, as a chart finds them through its index
    const parts = points.map((p) => markHover(port, p.ids, p.n)).filter((part) => part.hovered > 0);
    expect(joinedHover(whole, parts)).toEqual(markHover(port, all, rows));
  });

  it('keeps the whole mark\'s ids, rows and listing, and is not hovered with no part', () => {
    const whole = markHover(undefined, all, rows);
    expect(joinedHover(whole, [])).toEqual({ ids: ['a', 'b', 'c', 'd'], hovered: 0, rows: 6, listed: false });
  });

  it.each<[string, readonly (string | undefined)[], number]>([
    ['every row listed', ['a', 'b', 'a', undefined], 4],
    ['more rows than are listed', ['a', 'b'], 5],
    ['fewer rows counted than are listed', ['a', 'b', 'c'], 1],
    ['no count', ['a'], Number.NaN],
    ['a count below zero', ['a', 'b'], -3],
    ['no row', [], 0],
  ])('`wholeHover` answers what `markHover` does of the whole mark: %s', (_what, ids, count) => {
    const { hovered: _none, ...whole } = markHover(undefined, ids, count);
    expect(wholeHover(() => ids, ids.length, count)).toEqual(whole);
    // and with no count given, the list alone
    expect(wholeHover(() => ids, ids.length).rows).toBe(ids.length);
  });

  it('`wholeHover` lists the ids the first time they are asked for, once, and `joinedHover` does not ask', () => {
    const rowIds = vi.fn(() => all);
    const whole = wholeHover(rowIds, all.length, rows);
    const parts = [markHover(hoverPort(['b']), points[0]!.ids, points[0]!.n)];
    const joined = joinedHover(whole, parts);
    // the look reads the counts: nothing is listed for it
    expect([joined.hovered, joined.rows, joined.listed, whole.rows, whole.listed]).toEqual([1, 6, false, 6, false]);
    expect(rowIds).not.toHaveBeenCalled();
    // the voice reads the ids: listed then, and kept
    expect(joined.ids).toEqual(['a', 'b', 'c', 'd']);
    expect(joined.ids).toBe(whole.ids);
    expect(rowIds).toHaveBeenCalledTimes(1);
  });
});
