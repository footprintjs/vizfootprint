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
