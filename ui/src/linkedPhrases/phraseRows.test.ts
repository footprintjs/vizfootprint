/**
 * WHAT A PHRASE LIGHTS AND SAYS — the pure rule, table by table.
 *
 * | case | before | after |
 * |---|---|---|
 * | a commit or bookmark phrase (no saved id) | a click seeks | `seek`: lights nothing |
 * | a saved phrase, rows not read yet | — | `reading`: lights nothing |
 * | a saved phrase the session refused | — | `refused`, lights nothing, says "pointing lights nothing: <the session's sentence>" |
 * | a saved phrase with rows | — | `rows`, one id per row; words only when the live selections removed some |
 * | filtered-out words | — | none removed: none; one row: "its one row …"; else "K of N rows are filtered out here"; no rows: "it holds no rows here" |
 * | pointed words | — | none pointed: none; one row: "its one row is pointed at"; all: "all N rows of this phrase …"; some: "K of N rows of this phrase …" |
 */
import { describe, expect, it } from 'vitest';
import type { SavedRowsResult } from 'vizfootprint/session';
import { hoverPort, markHover } from '../charts/hover/index.js';
import { filteredWords, phraseRows, pointedWords } from './phraseRows.js';

const ok = (rowIds: string[], shown: number): SavedRowsResult => ({ ok: true, savedId: 'p1', name: 'east', table: 'd', rowIds, shown });

describe('phraseRows', () => {
  it.each([
    ['a commit or bookmark phrase', undefined, ok(['r1'], 1), { kind: 'seek' }],
    ['rows not read yet', 'p1', undefined, { kind: 'reading' }],
    ['refused', 'p1', { ok: false, savedId: 'p1', reason: 'not-held', rejected: 'no saved selection "p1" is held' } as SavedRowsResult, { kind: 'refused', said: 'pointing lights nothing: no saved selection "p1" is held' }],
    ['all shown', 'p1', ok(['r1', 'r2'], 2), { kind: 'rows', rowIds: ['r1', 'r2'] }],
    ['some filtered out', 'p1', ok(['r1', 'r2', 'r3'], 1), { kind: 'rows', rowIds: ['r1', 'r2', 'r3'], said: '2 of 3 rows are filtered out here' }],
  ] as const)('%s', (_name, savedId, answer, expected) => {
    expect(phraseRows(savedId, answer)).toEqual(expected);
  });
});

describe('filteredWords', () => {
  it.each([
    [0, 0, 'it holds no rows here'],
    [3, 3, undefined],
    [1, 0, 'its one row is filtered out here'],
    [1, 1, undefined],
    [5, 2, '3 of 5 rows are filtered out here'],
    [5, 0, '5 of 5 rows are filtered out here'],
  ] as const)('%i held, %i shown → %s', (held, shown, words) => {
    expect(filteredWords(held, shown)).toBe(words);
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
