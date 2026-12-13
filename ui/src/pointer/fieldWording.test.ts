import { expect, it, vi } from 'vitest';
import { createCaptions, stepWords } from './captions.js';
import { recordWords } from './recordWords.js';

const cause = { requestedBy: 'agent', computedBy: 'agent' } as const;
const viewId = 'samples';
const pick = { verb: 'select', viewId, cause, field: 'node_id' } as const;
const wording = { fieldLabel: 'Node', rowField: pick.field };

it('presents labels without changing record identity or dropping the record guards', () => {
  const fieldLabel = 'Mean latency';
  const args = ['select', viewId, 'avg_us', 37] as const;
  expect(recordWords(...args, { fieldLabel })).toBe('Mean latency = 37');
  expect(recordWords(...args)).toBe('avg_us = 37');
  expect(recordWords(...args, { fieldLabel: ' ' })).toBe('avg_us = 37');
  expect(recordWords(...args, { fieldLabel: 'Mean (µs)' })).toBe('"Mean (µs)" = 37');
  expect(recordWords(...args, { fieldLabel: 'Mean\u0085' })).toBe('"Mean\\u0085" = 37');
  expect(recordWords('select', viewId, 'pValue', 12, wording)).toBeUndefined();
  expect(recordWords('filter', viewId, 'avg_us', [1, 2], { fieldLabel })).toBe('Mean latency = 1 – 2');
  expect(stepWords({ ...pick, field: 'avg_us', value: 37 }, { fieldLabel })).toBe('Mean latency = 37');
});

it('counts distinct placeable row IDs only when their key matches this view', () => {
  const act = { ...pick, values: [1, 2] };
  expect(stepWords(act)).toBe('Selecting 2 values of "node_id"');
  expect(stepWords(act, { ...wording, rowField: 'different' })).toBe('Selecting 2 values of "Node"');
  expect(stepWords(act, wording)).toBe('Selecting 2 rows');
  expect(stepWords({ ...act, exclude: true }, wording)).toBe('Leaving out 2 rows');
  expect(stepWords({ ...pick, value: 1 }, wording)).toBe('Selecting 1 row');
  expect(stepWords({ ...pick, values: [1, '1'] }, wording)).toBe('Selecting 1 row');
  expect(stepWords({ ...pick, values: [1, '01'] }, wording)).toBe('Selecting 2 rows');
  expect(stepWords({ ...pick, values: [1, 2 ** 54] }, wording)).toBe('Selecting 2 values of "Node"');
  expect(stepWords({ ...pick, values: [] }, wording)).toBe('Selecting 0 values of "Node"');
  expect(stepWords({ ...pick, values: null }, wording)).toBe('Clearing the selection on "Node"');
});

it('only applies a single display label to a single column', () => {
  const field = pick.field;
  expect(stepWords({ looksAt: { viewId, field } }, wording)).toBe('pointing at the column "Node"');
  expect(stepWords({ look: { viewId, field, value: 1 } }, wording)).toContain('"Node"');
  const first = { field, dir: 'asc' } as const;
  const act = { verb: 'navigate', viewId, cause } as const;
  expect(stepWords({ ...act, sort: [first] }, wording)).toBe('Sorting by "Node" asc');
  expect(stepWords({ ...act, sort: [first, { field: 'latency', dir: 'desc' }] }, wording))
    .toBe('Sorting by "node_id" asc, "latency" desc');
});

it('falls back to standard captions when a host lookup throws', () => {
  const draw = vi.fn();
  const act = { ...pick, values: [1, 2] };
  createCaptions(draw, undefined, () => wording).start(act);
  expect(draw).toHaveBeenLastCalledWith({ phase: 'showing', words: 'Selecting 2 rows' });
  createCaptions(draw, undefined, () => { throw Error('lookup failed'); }).start(act);
  expect(draw).toHaveBeenLastCalledWith({ phase: 'showing', words: stepWords(act) });
});
