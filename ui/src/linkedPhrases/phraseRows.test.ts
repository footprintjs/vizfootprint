/**
 * WHAT A PHRASE LIGHTS AND SAYS — the pure rule, table by table.
 *
 * | case | before | after |
 * |---|---|---|
 * | a commit or bookmark phrase (no saved id) | a click seeks | `seek`: lights nothing |
 * | a saved phrase, rows not read yet | — | `reading`: lights nothing |
 * | a saved phrase the session refused | — | `refused`, lights nothing, says "pointing lights nothing: <the session's sentence>" |
 * | a saved phrase with rows | bare ids | `rows` ON ITS TABLE, plus the rows a relation carried (only when there are any) |
 * | every view draws every row it holds | — | no words |
 * | its own view draws all, the others none (the selection was made on its own view) | one global count: "2 of 2 rows are filtered out here" | "lit on 1 of 3 views; on "years" and "by binding" all 2 rows are filtered out" |
 * | several views say the same thing | — | named together, once: `on "a", "b" and "c" all 2 rows …` |
 * | a view on a table nothing carries rows to | — | counted in "lit on L of V views", never lit |
 * | the selection holds no rows | — | "it holds no rows" |
 * | a window could not judge | — | "read over today's rows of "books": <the reason's words>" |
 * | filtered words per view | — | one row: "its one row is filtered out"; none drawn: "all N rows …"; else "K of N rows are filtered out" |
 * | pointed words | — | none pointed: none; one row: "its one row is pointed at"; all: "all N rows of this phrase …"; some: "K of N rows of this phrase …" |
 */
import { describe, expect, it } from 'vitest';
import type { SavedRowsInView, SavedRowsResult } from 'vizfootprint/session';
import { hoverPort, markHover } from '../charts/hover/index.js';
import { drawnWords, filteredWords, phraseRows, pointedWords } from './phraseRows.js';

type Ok = Extract<SavedRowsResult, { ok: true }>;
const view = (viewId: string, held: number, drawn: number, label?: string): SavedRowsInView => ({ viewId, table: 'books', reach: 'rows', held, drawn, ...(label === undefined ? {} : { label }) });
const ok = (rowIds: string[], views: SavedRowsInView[] = [view('v', rowIds.length, rowIds.length)], over: Partial<Ok> = {}): Ok => ({ ok: true, savedId: 'p1', name: 'east', table: 'books', rowIds, related: [], views, ...over });

describe('phraseRows', () => {
  it.each([
    ['a commit or bookmark phrase', undefined, ok(['r1']), { kind: 'seek' }],
    ['rows not read yet', 'p1', undefined, { kind: 'reading' }],
    ['refused', 'p1', { ok: false, savedId: 'p1', reason: 'not-held', rejected: 'no saved selection "p1" is held' } as SavedRowsResult, { kind: 'refused', said: 'pointing lights nothing: no saved selection "p1" is held' }],
    ['every view draws all', 'p1', ok(['r1', 'r2']), { kind: 'rows', rows: { table: 'books', ids: ['r1', 'r2'] } }],
    ['rows carried to another table', 'p1', ok(['2'], undefined, { related: [{ table: 'loans', rowIds: ['1', '5'], via: { near: 'id', far: 'book' } }] }), { kind: 'rows', rows: { table: 'books', ids: ['2'], related: [{ table: 'loans', ids: ['1', '5'] }] } }],
    ['some filtered out on one view', 'p1', ok(['r1', 'r2', 'r3'], [view('v', 3, 1)]), { kind: 'rows', rows: { table: 'books', ids: ['r1', 'r2', 'r3'] }, said: 'lit on 1 of 1 view; on "v" 2 of 3 rows are filtered out' }],
  ] as const)('%s', (_name, savedId, answer, expected) => {
    expect(phraseRows(savedId, answer)).toEqual(expected);
  });
});

describe('drawnWords — what the views draw, view by view', () => {
  it.each([
    ['every view draws every row', ok(['a', 'b'], [view('shelves', 2, 2), view('years', 2, 2)]), undefined],
    ['its own view draws all, the others none', ok(['a', 'b'], [view('shelves', 2, 2), view('years', 2, 0), view('bindings', 2, 0, 'by binding')]), 'lit on 1 of 3 views; on "years" and "by binding" all 2 rows are filtered out'],
    ['three views say one thing, a fourth another', ok(['a', 'b'], [view('a', 2, 0), view('b', 2, 0), view('c', 2, 0), view('d', 2, 1)]), 'lit on 1 of 4 views; on "a", "b" and "c" all 2 rows are filtered out; on "d" 1 of 2 rows are filtered out'],
    ['a view on a table nothing carries rows to', ok(['a'], [view('shelves', 1, 1), { viewId: 'ledger~loans', table: 'loans', reach: 'unrelated' }]), 'lit on 1 of 2 views'],
    ['a carried table where a view keeps some', ok(['a'], [view('shelves', 1, 1), { viewId: 'ledger~loans', label: 'loans by month', table: 'loans', reach: 'rows', held: 5, drawn: 2 }]), 'lit on 2 of 2 views; on "loans by month" 3 of 5 rows are filtered out'],
    ['no rows held', ok([], [view('shelves', 0, 0)]), 'it holds no rows'],
    ['no rows held, and a window could not judge', ok([], [], { notJudged: [{ table: 'books', reason: 'data-replaced' }] }), 'it holds no rows; read over today\'s rows of "books": the data was replaced since this point'],
    ['all drawn, but a window could not judge', ok(['a'], [view('shelves', 1, 1)], { notJudged: [{ table: 'books', reason: 'nonsense' as never }] }), 'lit on 1 of 1 view; read over today\'s rows of "books": reason not stated'],
    ['no view draws rows at all', ok(['a'], []), undefined],
  ] as const)('%s', (_name, answer, words) => {
    expect(drawnWords(answer)).toBe(words);
  });
});

describe('filteredWords', () => {
  it.each([
    [1, 0, 'its one row is filtered out'],
    [5, 2, '3 of 5 rows are filtered out'],
    [5, 0, 'all 5 rows are filtered out'],
  ] as const)('%i held, %i drawn → %s', (held, drawn, words) => {
    expect(filteredWords(held, drawn)).toBe(words);
  });
});

describe('pointedWords — by the hover owner\'s rule', () => {
  it.each([
    [['r9'], ['r1', 'r2'], undefined],
    [['r1'], ['r1'], 'its one row is pointed at'],
    [['r1', 'r2'], ['r1', 'r2'], 'all 2 rows of this phrase are pointed at'],
    [['r2'], ['r1', 'r2', 'r3', 'r4'], '1 of 4 rows of this phrase are pointed at'],
    // two rows sharing one id are two rows, as on a chart
    [['a'], ['a', 'a', 'b'], '2 of 3 rows of this phrase are pointed at'],
    // a string id never matches a number spelled the same: `1` is not `'1'`
    [['1'], ['01', '1.0'], undefined],
  ] as const)('hover %j over rows %j → %s', (keys, rows, words) => {
    expect(pointedWords(markHover(hoverPort(keys), rows))).toBe(words);
  });
});
