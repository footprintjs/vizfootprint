import { describe, expect, it } from 'vitest';
import type { LineScaleMember } from '../lineScaleGroup.js';
import { readEvidence } from './evidence.js';

const rows = [
  { x: 2, y: 4, s: 'Rate' },
  { x: 2, y: 8, s: 'Rate' },
  { x: 3, y: 0, s: 'Rate' },
  { x: 4, y: null, s: 'Rate' },
];
const member: LineScaleMember = {
  cut: { cursor: null, tableVersions: new Map([['t', null]]) },
  view: { viewId: 'near', chartKind: 'line' },
  table: 't',
  columns: [
    { field: 'x', type: 'number' },
    { field: 'y', type: 'number' },
    { field: 's', type: 'string' },
  ],
  encodings: { x: 'x', y: 'y', color: 's' },
  window: {
    ok: true,
    columns: ['x', 'y', 's'],
    start: 0,
    count: 4,
    rows,
    rowIds: [],
    positional: true,
    clauses: [],
    version: null,
    cursor: null,
  },
};
describe('line readout evidence from complete windows', () => {
  it('keeps grouped mean, actual zero, missing value and missing observation distinct', () => {
    const data = readEvidence(member)!;
    expect(data.at(2)).toEqual([{ series: 'Rate', status: 'observed', value: 6, count: 2 }]);
    expect(data.at(3)[0]).toEqual({ series: 'Rate', status: 'observed', value: 0, count: 1 });
    expect(data.at(4)[0]).toEqual({ series: 'Rate', status: 'missing-value' });
    expect(data.at(5)[0]).toEqual({ series: 'Rate', status: 'no-observation' });
  });
  it('refuses a nonempty projection without the field governing the selected score', () => {
    expect(
      readEvidence({
        ...member,
        absence: { field: 'quality', states: ['present', 'unknown'], governs: ['y'] },
      }),
    ).toBeNull();
  });
});

it('covers missing and mixed values, aliases, invalid positions and an empty member', () => {
  function withRows(
    rows: Record<string, unknown>[],
    projection = ['x', 'y', 's'],
    extra: Partial<LineScaleMember> = {},
  ) {
    if (!member.window.ok) throw new Error('expected fixture window');
    return readEvidence({
      ...member,
      ...extra,
      window: { ...member.window, columns: projection, rows, count: rows.length },
    });
  }
  expect(withRows([])?.at(20)).toEqual([{ status: 'no-observation' }]);
  expect(withRows([{ x: '', s: 'skip', y: 4 }])?.at(20)).toEqual([{ status: 'no-observation' }]);
  expect(
    withRows([
      { x: 2, s: 'Rate', y: 2 },
      { x: 2, s: 'Rate', y: null },
    ])?.at(2)[0]?.status,
  ).toBe('incomplete');
  expect(
    withRows([
      { x: 2, s: 7, y: 1 },
      { x: 2, s: '7', y: 1 },
    ]),
  ).toBeNull();
  expect(withRows(rows, ['x', 'y'])).toBeNull();
  expect(withRows(rows, ['s', 'y'])).toBeNull();
  expect(withRows([{ x: 2, value: 3 }], ['x', 'value'], { encodings: { x: 'x' } })?.at(2)[0]).toMatchObject({
    status: 'observed',
    value: 3,
  });
  expect(
    withRows([
      { x: 2, s: 'Rate', y: Number.MAX_VALUE },
      { x: 2, s: 'Rate', y: Number.MAX_VALUE },
    ])?.at(2)[0]?.status,
  ).toBe('incomplete');
});

it('uses the governing state before reading the value or disclosing a series identity', () => {
  if (!member.window.ok) throw new Error('fixture');
  for (const field of ['x', 'y', 's']) {
    const row = { x: 2, y: 8, s: 'Rate', state: 'unknown' };
    const data = readEvidence({
      ...member,
      absence: { field: 'state', states: ['present', 'unknown'], governs: [field] },
      window: { ...member.window, columns: ['x', 'y', 's', 'state'], rows: [row], count: 1 },
    });
    if (field === 'y') expect(data?.at(2)).toEqual([{ series: 'Rate', status: 'incomplete' }]);
    else expect(data).toBeNull();
  }
});

it('requires a readable window and accepts present governed values', () => {
  expect(
    readEvidence({ ...member, window: { ok: false, reason: 'unknown-view', rejected: 'near' } }),
  ).toBeNull();
  if (!member.window.ok) throw new Error('fixture');
  const data = readEvidence({
    ...member,
    absence: { field: 'state', states: ['present', 'unknown'], governs: ['y'] },
    window: {
      ...member.window,
      columns: ['x', 'y', 's', 'state'],
      rows: [{ x: 2, y: 9, s: 'Rate', state: 'present' }],
      count: 1,
    },
  });
  expect(data?.at(2)[0]).toMatchObject({ status: 'observed', value: 9 });
});
