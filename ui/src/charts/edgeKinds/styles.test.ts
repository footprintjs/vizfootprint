import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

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
