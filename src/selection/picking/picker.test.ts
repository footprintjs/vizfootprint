import { expect, it, vi } from 'vitest';
import { createPointIndex } from '../../interaction/index.js';
import { buildDashboard } from '../../def/index.js';
import { markPicking, type MarkPickerOptions } from '../index.js';

const marks = [
  { id: 'left', rowIds: ['A'], x: 2, y: 5 },
  { id: 'right', rowIds: ['B'], x: 4, y: 5 },
];

it('records a tied pick in a real session with no DOM, preserving its cause and typed values', async () => {
  const session = buildDashboard({
    data: { readings: { rows: [{ id: 'A' }, { id: 'B' }], key: 'id' } },
    actors: { plot: { actor: 'user' } },
  }).createSession();
  const createIndex = vi.fn(createPointIndex);
  const read = vi.fn(() => marks);
  let pending: Promise<unknown> | undefined;
  const options: MarkPickerOptions = {
    createIndex, field: 'id',
    onPick(hit) {
      expect(markPicking.emitPick(options, 'nearest', hit, {
        onEmit(emission, intent) {
          expect(markPicking.pickOrigin(intent, 2)).toEqual({ method: 'nearest', marks: 2, tied: true });
          const { values } = emission.rawValue as { values: string[] };
          pending = session.dispatch({
            verb: 'select', viewId: 'plot', field: 'id', values,
            cause: { requestedBy: 'user', computedBy: 'user', intent },
          });
        },
      })).toBe('Requested');
    },
  };
  const pick = markPicking.picker(read, undefined, options);
  expect(read).not.toHaveBeenCalled();
  expect(pick({ x: 3, y: 5 })).toBe('hit');
  await pending;
  expect(session.log.records).toHaveLength(1);
  expect((await session.overview()).activeSelections[0]).toMatchObject({ field: 'id', value: { values: ['A', 'B'] } });
  expect(pick('absent')).toBe('miss');
  expect(createIndex).toHaveBeenCalledTimes(1);
  expect(createIndex.mock.calls[0]![0]).toEqual([{ x: 2, y: 5 }, { x: 4, y: 5 }]);
  expect(session.log.records).toHaveLength(1);
});

it('validates settings without reading any mark and refuses duplicate target IDs', () => {
  const read = vi.fn(() => [marks[0]!, marks[0]!]);
  expect(() => markPicking.picker(read, undefined, { createIndex: createPointIndex, k: 0 })).toThrow(RangeError);
  expect(read).not.toHaveBeenCalled();
  const pick = markPicking.picker(read, undefined, { createIndex: createPointIndex });
  expect(pick('left')).toBe('miss');
});

it('preserves exclusions and clearing', async () => {
  const { matchEmission } = await import('../index.js');
  expect(matchEmission('id', [1], true).rawValue).toEqual({ values: [1], exclude: true });
  expect(matchEmission('id', null).rawValue).toBeNull();
});

it('requires the field that supplied row IDs and keeps typed cells on a declared alternate key', () => {
  const onEmit = vi.fn();
  const hit = { markIds: ['mark'], rowIds: ['7'] };
  const options = { createIndex: createPointIndex, field: 'ticket', cells: () => [7] };
  expect(markPicking.emitPick(options, 'nearest', hit, { onEmit })).toBe('Unavailable');
  expect(markPicking.emitPick({ ...options, idField: null }, 'nearest', hit, { onEmit })).toBe('Unavailable');
  expect(onEmit).not.toHaveBeenCalled();
  const declared = { ...options, idField: 'ticket' };
  expect(markPicking.emitPick(declared, 'nearest', hit, { onEmit })).toBe('Requested');
  expect(onEmit.mock.calls[0]![0]).toEqual({ rawValue: { values: [7] }, encoding: { kind: 'match', field: 'ticket' } });
});

it('filters impossible centers before binding IDs and rejects malformed regions without clipping', () => {
  const createIndex = vi.fn(createPointIndex);
  const onPick = vi.fn();
  const edge = { x: 1e9, y: -1e9 };
  const outside = { x: edge.x + 1, y: edge.y };
  const pick = markPicking.picker(() => [
    { ...marks[0]!, ...outside },
    { ...marks[0]!, ...edge },
    { ...marks[1]!, x: 0, y: -1e9 - 1 },
  ], undefined, { createIndex, onPick });
  expect(pick('left')).toBe('hit');
  expect(createIndex.mock.calls[0]![0]).toEqual([edge]);
  expect(pick('right')).toBe('miss');
  expect(pick(outside)).toBe('miss');
  expect(pick({ mode: 'radius', center: outside, radius: 1 })).toBe('invalid');
  expect(pick({ mode: 'box', box: { left: 0, top: 0, right: outside.x, bottom: 1 } })).toBe('invalid');
  expect(pick({ mode: 'lasso', vertices: [edge, outside, marks[0]!] })).toBe('invalid');
  expect(onPick).toHaveBeenCalledOnce();
  expect(onPick).toHaveBeenCalledWith({ markIds: ['left'], rowIds: ['A'] });
});
