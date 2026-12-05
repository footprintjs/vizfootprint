import { expect, it } from 'vitest';
import { buildDashboard, frameDomains } from './index.js';

const target = { value: 5, label: 'Goal' };
const channels = ['x', 'y'];
function build(kind: string, channel: string, initial: Record<string, string>, value: unknown = 5) {
  return buildDashboard({
    meta: { title: 'Goal' }, actors: { v: { actor: 'user', label: 'Samples' } }, defaultTable: 't',
    data: { t: { rows: [{ x: 1, measurement: value }], columns: { measurement: { type: typeof value === 'number' ? 'number' : 'string' } } } },
    encodings: [{ viewId: 'v', chartKind: kind, channels, initial, frame: { [channel]: { target } } }],
  } as never);
}
it('accepts a numeric y and refuses a horizontal, missing, categorical or unsupported axis at build', () => {
  const xy = { x: 'x', y: 'measurement' };
  expect(() => build('scatter', 'y', xy)).not.toThrow();
  expect(() => build('scatter', 'x', xy)).toThrow('on y');
  expect(() => build('scatter', 'y', { x: 'x' })).toThrow('bound y');
  expect(() => build('scatter', 'y', xy, 'sample')).toThrow('needs a number');
  expect(() => build('table', 'y', xy)).toThrow('point, bar');
});

it('retains the declaration when no numeric span can be folded', () => {
  for (const type of ['unknown', 'number'] as const) {
    const result = frameDomains([{ layerId: 'one', channels: { y: { type, values: [] } } }], { y: { target } });
    expect(result.y).toMatchObject({ unfolded: true, target });
  }
});
