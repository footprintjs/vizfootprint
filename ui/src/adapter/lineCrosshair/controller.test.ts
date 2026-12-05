import { expect, it, vi } from 'vitest';
import type { LineScaleMember } from '../lineScaleGroup.js';
import { createLineCrosshair } from './controller.js';

const group = { id: 'quantity', views: ['a', 'b', 'c'] };
const current = { cursor: null, tableVersions: new Map([['t', null]]) };
function member(id: string, xs: number[]): LineScaleMember {
  return {
    cut: current,
    view: { viewId: id, chartKind: 'line' },
    table: 't',
    columns: [
      { field: 'x', type: 'number' },
      { field: 'value', type: 'number' },
    ],
    encodings: { x: 'x' },
    window: {
      ok: true,
      version: null,
      cursor: null,
      columns: ['x', 'value'],
      start: 0,
      count: xs.length,
      rows: xs.map((x) => ({ x, value: x })),
      positional: true,
      clauses: [],
      rowIds: xs.map(String),
    },
  };
}
const members = new Map([
  ['a', member('a', [1, 3])],
  ['b', member('b', [3, 7])],
  ['c', member('c', [2, 8])],
]);
const edges = [
  { source: 'a', target: 'b' },
  { source: 'b', target: 'c' },
];

it('one snapped coordinate reaches only the driving view and its direct recipients', () => {
  const c = createLineCrosshair(group, [...edges, edges[0]!]);
  const listen = vi.fn(),
    off = c.subscribe(listen);
  expect(c.update(current, members).ok).toBe(true);
  const { members: owners } = c.getSnapshot();
  const a = owners.get('a')!,
    b = owners.get('b')!,
    d = owners.get('c')!;
  c.pointer(d, 2);
  c.pointer(a, NaN);
  expect(c.getSnapshot().active).toBeNull();
  c.pointer(a, 5);
  expect(c.getSnapshot().active?.x).toBe(3);
  expect([...c.getSnapshot().active!.rows.keys()]).toEqual(['a', 'b']);
  c.pointer(a, 5.1);
  expect(c.getSnapshot().active?.x).toBe(7);
  const last = listen.mock.calls.length;
  c.pointer(a, 9);
  expect(listen).toHaveBeenCalledTimes(last);
  c.keyboard(a, 'focus');
  c.pointer(b, 2);
  c.clear(a, 'pointer');
  expect(c.getSnapshot().active?.owner).toBe(a);
  c.keyboard(a, 'Home');
  c.keyboard(a, 'ArrowLeft');
  expect(c.getSnapshot().active?.x).toBe(1);
  c.keyboard(a, 'End');
  c.keyboard(a, 'ArrowRight');
  expect(c.getSnapshot().active?.x).toBe(7);
  c.keyboard(a, 'ArrowLeft');
  expect(c.getSnapshot().active?.x).toBe(3);
  c.clear(a, 'keyboard');
  c.keyboard(b, 'focus');
  expect(c.getSnapshot().active?.x).toBe(2);
  expect([...c.getSnapshot().active!.rows.keys()]).toEqual(['b', 'c']);
  c.invalidate();
  c.pointer(a, 3);
  expect(c.getSnapshot().active).toBeNull();
  const count = listen.mock.calls.length;
  off();
  c.invalidate();
  expect(listen).toHaveBeenCalledTimes(count);
});
it('invalidates every old occurrence on refusal and on replacement', () => {
  const c = createLineCrosshair(group, edges);
  c.update(current, members);
  const old = c.getSnapshot().members.get('a')!;
  c.pointer(old, 3);
  expect(c.update({ ...current }, members)).toMatchObject({ ok: false, frames: {}, reason: 'stale-member' });
  c.update(current, members);
  c.keyboard(old, 'Home');
  expect(c.getSnapshot().active).toBeNull();
  const b = member('b', [1]);
  expect(
    c.update(current, new Map(members).set('b', { ...b, encodings: { x: 'x', y: 'missing' } })),
  ).toMatchObject({ ok: false, frames: {}, reason: 'incomplete-evidence' });
  expect(c.getSnapshot().members.size).toBe(0);
});
it('clears when direct participants have no x even if another group member supplies the scale', () => {
  const c = createLineCrosshair(group, edges);
  c.update(current, new Map(members).set('a', member('a', [])).set('b', member('b', [])));
  c.keyboard(c.getSnapshot().members.get('a')!, 'focus');
  expect(c.getSnapshot().active).toBeNull();
  expect(c.canDrive('c')).toBe(false);
});
it.each([
  { source: 'a', target: 'a' },
  { source: 'off', target: 'b' },
  { source: 'a', target: 'off' },
])('refuses invalid edge %o', (edge) => {
  expect(() => createLineCrosshair(group, [edge])).toThrow('two different views');
});
