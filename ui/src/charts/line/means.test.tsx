// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createArrayProfileProvider, profileData, profileMeasureAdapter, profileStatisticAssertion } from 'vizfootprint/data';
import { VizLine } from '../VizLine.js';
import type { MarkFrame } from '../../contract/locate.js';
import { linearScale } from '../../primitives/scales.js';
import { runGeometry } from './geometry.js';

afterEach(cleanup);

const query = {
  source: { id: 'readings', version: '1' }, selectionRef: 'bucket-1',
  field: 'v', unit: 'ms', grain: 'sample', statistic: 'mean',
} as const;

const readings = (values: number[]) => createArrayProfileProvider({
  source: query.source, table: 'samples', grain: query.grain,
  columns: [{ name: query.field, type: 'number', role: 'measure', unit: query.unit, meaning: 'Reading' }],
}, values.map(v => ({ v })));

async function check(values: number[], expected: number, display: string) {
  const data = values.map((value, i) => ({ at: 1, value, rowIds: ['row' + i] }));
  const point = runGeometry(data).series[0]!.points[0]!;
  expect(point).toMatchObject({ mean: expected, n: values.length, allContributorsNamed: true, ids: data.flatMap(p => p.rowIds) });

  let read!: () => MarkFrame | undefined;
  const { container, unmount } = render(<VizLine data={[...data, { at: 2, value: 1 }]}
    screen={{ attach(get) { read = get; return () => {}; } }} />);
  expect(container.querySelector('.vzf-line-dot title')?.textContent).toBe(`1 · mean value ${display} (${values.length} rows)`);
  expect(container.querySelectorAll('.vzf-line-dot')).toHaveLength(2);
  expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  const frame = read()!;
  expect(frame.omitted).toBe(0);
  expect(frame.marks[0]).toMatchObject({ mean: true, measure: expected });
  unmount();

  const result = await profileData(readings(values), {
    kind: 'profile', version: 1, ops: 1, source: query.source, selectionRef: query.selectionRef,
    fields: [{ field: query.field, statistics: ['mean'] }],
  }, { operationId: 'profile-1', resultRef: 'result-1' });
  const saved = profileStatisticAssertion(JSON.parse(JSON.stringify(result)), {
    field: query.field, statistic: 'mean', scope: 'bucket', epoch: 0, stratum: 'quoted',
  });
  expect(saved.value).toBe(expected);
  expect(JSON.parse(saved.provenance).known).toBe(values.length);
}

it('agrees with an integer sum before division across every ordering of the cancellation example', async () => {
  const a = 1e16;
  const input = [a, 1, -a];
  const reference = Number(input.reduce((sum, n) => sum + BigInt(n), 0n)) / input.length;
  for (const first of input) {
    const pair = input.filter(value => value !== first);
    await check([first, ...pair], reference, '0.333');
    await check([first, ...pair.reverse()], reference, '0.333');
  }
});

it('keeps representable positive and negative means when the sum overflows', async () => {
  await check([1e308, 1e308], 1e308, '1e+308');
  await check([-1e308, -1e308], -1e308, '-1e+308');
  await check([Number.MAX_VALUE, Number.MAX_VALUE], Number.MAX_VALUE, String(Number.MAX_VALUE));
});

it('agrees with the guarded measurement reader on its admitted range and preserves its limit', async () => {
  const allowed = [Number.MAX_SAFE_INTEGER, 2, -Number.MAX_SAFE_INTEGER];
  const measured = await profileMeasureAdapter(readings(allowed), query).calculate(query);
  expect(measured.value).toBe(2 / 3);
  await check(allowed, measured.value!, '0.667');
  await expect(profileMeasureAdapter(readings([1e16, 1, -1e16]), query).calculate(query)).rejects.toThrow();
});

it('projects opposite extreme means and subnormal spans without dropping either endpoint', () => {
  for (const value of [1e308, Number.MIN_VALUE]) {
    const y = linearScale(-value, value, 260, 20);
    expect([-value, 0, value].map(y)).toEqual([260, 140, 20]);
    expect([260, 140, 20].map(y.invert)).toEqual([-value, 0, value]);
    const points = [-value, 0, value].flatMap((reading, at) => Array(2).fill({ at, value: reading }));
    const { container, unmount } = render(<VizLine data={points} />);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    const screen = [...container.querySelectorAll('.vzf-line-dot')].map(dot => Number(dot.getAttribute('cy')));
    expect(screen).toHaveLength(3);
    expect(screen[0]).toBeGreaterThan(screen[1]!);
    expect(screen[1]).toBeGreaterThan(screen[2]!);
    unmount();
  }
});
