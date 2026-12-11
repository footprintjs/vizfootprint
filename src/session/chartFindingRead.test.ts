import { expect, it } from 'vitest';
import { checkFinding } from './chartFindingRead.js';
import type { ChartFinding } from '../log/chartFinding.js';
import type { ViewQueryResult } from './types.js';

const marks: ChartFinding = { kind: 'marks', label: 'Group', field: 'v', value: 'red' };
const line: ChartFinding = { kind: 'line', label: 'Target', field: 'v', at: 3, axis: 'y' };
const page = (values: unknown[], rest = {}): ViewQueryResult => ({
  ok: true, columns: ['v'], rows: values.map(v => v === undefined ? {} : { v }),
  rowIds: values.map((_, i) => String(i)), positional: false, version: null, cursor: null,
  count: values.length, start: 0, clauses: [], ...rest,
});
it('reads subsequent pages and stops at an actual match or an incomplete read', async () => {
  const offsets: number[] = [];
  expect(await checkFinding(marks, async offset => {
    offsets.push(offset);
    return offset ? page(['red'], { start: 1, count: 2 }) : page(['green'], { count: 2 });
  })).toBeUndefined();
  expect(offsets).toEqual([0,1]);
  for (const input of [page([4], {notJudged: [{}]}), page([], {start: 1}), page([1], {rowIds: []}), page([], {count: 1})])
    expect(await checkFinding(marks, async () => input)).toMatch(/completely/);
  expect(await checkFinding(marks, async () => ({ok: false, reason: 'engine', rejected: 'Unavailable'}))).toBe('Unavailable');
});
it('distinguishes missing typed cells, absent numbers and unknown category endpoints', async () => {
  const read = async () => page([undefined, null, 2, false, 'north', 'south']);
  expect(await checkFinding(marks, read)).toContain('does not hold value');
  expect(await checkFinding(line, async () => page([NaN, false]))).toContain('no numbers');
  expect(await checkFinding({...line, at: 'nort'}, read)).toContain('north');
  expect(await checkFinding({...line, at: 'south'}, read)).toBeUndefined();
  expect(await checkFinding({kind: 'band', axis: 'x', field: 'v', label: 'Bounds', from: 1, to: 4}, async () => page([8, 1]))).toBeUndefined();
});
