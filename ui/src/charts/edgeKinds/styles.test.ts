import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { networkPicture } from 'vizfootprint/interaction';

const css = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');
/** The width the stylesheet gives an edge with these classes. The rule for forced colours stands further in, and sets none. */
function width(classes: string): number {
  const rule = `\n:where(.vzf) .vzf-net-edge.${classes} {`;
  expect(css.split(rule)).toHaveLength(2);
  return Number(/stroke-width: ([\d.]+);/.exec(css.split(rule)[1]!.split('}')[0]!)![1]);
}

it('keeps a light line thinner than a normal one in the same state, and shows each state by its width too', () => {
  const [normal, light] = [
    ['vzf-net-kind', 'vzf-net-kind.vzf-excluded', 'vzf-net-kind:is(.vzf-net-pointed, .vzf-selected)'],
    ['vzf-net-light', 'vzf-net-light.vzf-excluded', 'vzf-net-light:is(.vzf-net-pointed, .vzf-selected)'],
  ].map((states) => states.map(width)) as [number[], number[]];
  for (const widths of [normal, light]) expect(widths).toEqual([...new Set(widths)].sort((a, b) => a - b));
  light.forEach((each, state) => { expect(each).toBeLessThan(normal[state]!); });
  // left out is told from a normal line that is not, and selected from every line that is not
  expect(light[1]).toBeLessThan(normal[0]!);
  expect(light[2]).toBeGreaterThan(normal[1]!);
});

it('draws a line for several kinds as two thin ones: each about as wide as a light line, and wider under the pointer', () => {
  const [resting, pointed] = ['vzf-net-double', 'vzf-net-double:is(.vzf-net-pointed, .vzf-selected)'].map(width) as [number, number];
  const gap = Number(/\.vzf-net-gap \{\s*stroke: var\(--vzf-surface\);\s*stroke-width: ([\d.]+);/.exec(css)![1]);
  const [side, sidePointed] = [(resting - gap) / 2, (pointed - gap) / 2];
  expect(gap).toBeGreaterThanOrEqual(1.5); // seen as two
  expect(side).toBeGreaterThanOrEqual(width('vzf-net-light'));
  expect(side).toBeLessThan(width('vzf-net-kind'));
  expect(sidePointed).toBeGreaterThan(side);
});

it('gives them an arrowhead that is wider than the two lines, also under the pointer', () => {
  const grown = Number(/\n:where\(\.vzf\) \.vzf-net-edge\.vzf-net-double polygon \{\s*stroke-width: ([\d.]+);\s*stroke-linejoin: round;\s*\}/.exec(css)![1]);
  const two = { directed: true, nodes: [{ key: 'a', row: 0 }, { key: 'b', row: 1 }], edges: [{ row: 0, source: 0, target: 1 }] };
  const [, a, b] = networkPicture(two, [{ x: 0, y: 0, r: 5 }, { x: 0, y: 100, r: 5 }]).edges[0]!.arrow!;
  expect(Math.hypot(a!.x - b!.x, a!.y - b!.y) + grown).toBeGreaterThanOrEqual(width('vzf-net-double:is(.vzf-net-pointed, .vzf-selected)') + 3);
});
