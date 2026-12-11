/**
 * WHAT A PHRASE LIGHTS AND SAYS — the pure rule, table by table.
 *
 * | case | before | after |
 * |---|---|---|
 * | a phrase citing nothing to read (no saved id, no ref, a ref with no target) | a click seeks | `seek`: lights nothing |
 * | a commit or bookmark phrase | `seek`: lit nothing | read like a saved one: `reading`, `refused` (a moment with no selection in force says so), or `rows` with the same per-view words |
 * | a saved phrase, rows not read yet | — | `reading`: lights nothing |
 * | a saved phrase the session refused | — | `refused`, lights nothing, says "pointing lights nothing: <the session's sentence>" |
 * | a saved phrase with rows | bare ids | `rows` ON ITS TABLE, plus the rows a relation carried (only when there are any) |
 * | every view draws every row it holds | — | no words |
 * | its own view draws all, the others none (the selection was made on its own view) | one global count: "2 of 2 rows are filtered out here" | "lit on 1 of 3 views; on "years" and "by binding" all 2 rows are filtered out" |
 * | several views say the same thing | — | named together, once: `on "a", "b" and "c" all 2 rows …` |
 * | a view on a table nothing carries rows to | "lit on 1 of 2 views", never says why | `not lit on "loans": no relation to "books"` |
 * | a view on a table two relations join | counted, never said | `not lit on "x": more than one relation to "books", so its rows are ambiguous` |
 * | a view whose table is not here at this moment | counted, never said | `not lit on "x": its table "acts" is not a table at this moment` |
 * | a related view no row is joined to | counted, never said | `not lit on "x": no row of "loans" is joined to them` |
 * | an aggregate's group the selection holds some of | "lit on 2 of 2 views", no words; the bar marked `all` | `on "by shelf" 1 of 2 rows is only partly in it`; `related[].partly` reaches the hover |
 * | a view both filtered and partly | — | `on "x" 1 of 3 rows are filtered out, and its one row is only partly in it` |
 * | partly words | — | one drawn: "its one row …"; all: "all N rows …"; else "K of N rows is/are only partly in it" |
 * | the selection holds no rows | — | "it holds no rows" |
 * | a window could not judge | — | "read over today's rows of "books": <the reason's words>" |
 * | filtered words per view | — | one row: "its one row is filtered out"; none drawn: "all N rows …"; else "K of N rows are filtered out" |
 * | pointed words | — | none pointed: none; one row: "its one row is pointed at"; all: "all N rows of this phrase …"; some: "K of N rows of this phrase …" |
 * | pointed words, rows pointed at only in part | — | "its one row is pointed at only in part"; "K of N rows … , P of them only in part" — never "all" |
 */
import { describe, expect, it } from 'vitest';
import type { MomentRowsResult, SavedRowsInView, SavedRowsResult } from 'vizfootprint/session';
import type { MomentRows } from './momentRows.js';
import { hoverPort, markHover } from '../charts/hover/index.js';
import { drawnWords, filteredWords, partlyWords, phraseRows, pointedWords } from './phraseRows.js';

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
    ['an aggregate group held in part', 'p1', ok(['b1'], [view('v', 1, 1)], { related: [{ table: 'by_shelf', rowIds: ['poetry', 'letters'], via: { near: 'shelf', far: 'shelf' }, partly: ['poetry'] }] }), { kind: 'rows', rows: { table: 'books', ids: ['b1'], related: [{ table: 'by_shelf', ids: ['poetry', 'letters'], partly: ['poetry'] }] } }],
    ['some filtered out on one view', 'p1', ok(['r1', 'r2', 'r3'], [view('v', 3, 1)]), { kind: 'rows', rows: { table: 'books', ids: ['r1', 'r2', 'r3'] }, said: 'lit on 1 of 1 view; on "v" 2 of 3 rows are filtered out' }],
  ] as const)('%s', (_name, savedId, answer, expected) => {
    expect(phraseRows(savedId, answer)).toEqual(expected);
  });

  const step = (rowIds: string[], views: SavedRowsInView[] = [view('v', rowIds.length, rowIds.length)]): MomentRowsResult => ({ ok: true, commitId: 's2', table: 'books', rowIds, related: [], views });
  it.each([
    ['no ref', undefined, step(['r1']), { kind: 'seek' }],
    ['a ref with no target', {}, step(['r1']), { kind: 'seek' }],
    ['a step, not read yet', { commit: 's2' }, undefined, { kind: 'reading' }],
    ['a bookmark, not read yet', { bookmark: 'b1' }, undefined, { kind: 'reading' }],
    ['a step with no selection in force', { commit: 's2' }, { ok: false, commitId: 's2', reason: 'no-selection', rejected: 'no selection was in force at this step' } as MomentRowsResult, { kind: 'refused', said: 'pointing lights nothing: no selection was in force at this step' }],
    ['a bookmark the page does not hold', { bookmark: 'b9' }, { ok: false, bookmarkId: 'b9', reason: 'not-held', rejected: 'no bookmark "b9" is held' } as MomentRows, { kind: 'refused', said: 'pointing lights nothing: no bookmark "b9" is held' }],
    ['a step with rows', { commit: 's2' }, step(['r1', 'r2']), { kind: 'rows', rows: { table: 'books', ids: ['r1', 'r2'] } }],
    ['a bookmark, some filtered out', { bookmark: 'b1' }, step(['r1', 'r2', 'r3'], [view('v', 3, 1)]), { kind: 'rows', rows: { table: 'books', ids: ['r1', 'r2', 'r3'] }, said: 'lit on 1 of 1 view; on "v" 2 of 3 rows are filtered out' }],
    ['the saved ref form', { saved: 'p1' }, ok(['r1']), { kind: 'rows', rows: { table: 'books', ids: ['r1'] } }],
  ] as const)('a ref: %s', (_name, ref, answer, expected) => {
    expect(phraseRows(ref, answer)).toEqual(expected);
  });
});

describe('drawnWords — what the views draw, view by view', () => {
  it.each([
    ['every view draws every row', ok(['a', 'b'], [view('shelves', 2, 2), view('years', 2, 2)]), undefined],
    ['its own view draws all, the others none', ok(['a', 'b'], [view('shelves', 2, 2), view('years', 2, 0), view('bindings', 2, 0, 'by binding')]), 'lit on 1 of 3 views; on "years" and "by binding" all 2 rows are filtered out'],
    ['three views say one thing, a fourth another', ok(['a', 'b'], [view('a', 2, 0), view('b', 2, 0), view('c', 2, 0), view('d', 2, 1)]), 'lit on 1 of 4 views; on "a", "b" and "c" all 2 rows are filtered out; on "d" 1 of 2 rows are filtered out'],
    ['a view on a table nothing carries rows to', ok(['a'], [view('shelves', 1, 1), { viewId: 'ledger~loans', label: 'loans', table: 'loans', reach: 'unrelated' }]), 'lit on 1 of 2 views; not lit on "loans": no relation to "books"'],
    ['a view on a table two relations join', ok(['a'], [view('shelves', 1, 1), { viewId: 'x', table: 'pairs', reach: 'ambiguous' }]), 'lit on 1 of 2 views; not lit on "x": more than one relation to "books", so its rows are ambiguous'],
    ['a view whose table is not here', ok(['a'], [view('shelves', 1, 1), { viewId: 'x', table: 'acts', reach: 'not-here' }]), 'lit on 1 of 2 views; not lit on "x": its table "acts" is not a table at this moment'],
    ['two dark views for one reason, named together', ok(['a'], [view('shelves', 1, 1), { viewId: 'x', table: 'loans', reach: 'unrelated' }, { viewId: 'y', table: 'loans', reach: 'unrelated' }]), 'lit on 1 of 3 views; not lit on "x" and "y": no relation to "books"'],
    ['a related view no row is joined to', ok(['a'], [view('shelves', 1, 1), { viewId: 'x', table: 'loans', reach: 'rows', held: 0, drawn: 0 }]), 'lit on 1 of 2 views; not lit on "x": no row of "loans" is joined to them'],
    ['an aggregate group held in part', ok(['b1', 'b4', 'b5'], [view('shelves', 3, 3), { viewId: 'by_shelf', label: 'by shelf', table: 'by_shelf', reach: 'rows', held: 2, drawn: 2, partly: 1 }]), 'lit on 2 of 2 views; on "by shelf" 1 of 2 rows is only partly in it'],
    ['an aggregate group held wholly', ok(['b1', 'b2'], [view('shelves', 2, 2), { viewId: 'by_shelf', table: 'by_shelf', reach: 'rows', held: 1, drawn: 1 }]), undefined],
    ['filtered and partly on one view', ok(['a'], [view('shelves', 1, 1), { viewId: 'x', table: 'by_shelf', reach: 'rows', held: 3, drawn: 1, partly: 1 }]), 'lit on 2 of 2 views; on "x" 2 of 3 rows are filtered out, and its one row is only partly in it'],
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

describe('partlyWords', () => {
  it.each([
    [1, 1, 'its one row is only partly in it'],
    [2, 2, 'all 2 rows are only partly in it'],
    [1, 3, '1 of 3 rows is only partly in it'],
    [2, 3, '2 of 3 rows are only partly in it'],
  ] as const)('%i partly of %i drawn → %s', (partly, drawn, words) => {
    expect(partlyWords(partly, drawn)).toBe(words);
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

  it.each([
    [['r1'], ['r1'], 'its one row is pointed at only in part'],
    [['r1'], ['r1', 'r2'], '2 of 2 rows of this phrase are pointed at, 1 of them only in part'],
  ] as const)('in part %j over rows %j → %s', (partly, rows, words) => {
    expect(pointedWords(markHover(hoverPort(['r2'], undefined, partly), rows))).toBe(words);
  });
});
