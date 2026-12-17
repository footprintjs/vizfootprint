import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('scales absolute labels once and leaves em labels relative to the scaled root', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  expect(css).not.toMatch(/font(?:-size)?:\s*[.\d]+px|font-size:\s*calc\([^)]*em \*/);
  for (const [label, size] of [['tick', 10], ['barval', 11]]) {
    expect(css.split('.vzf-' + label + ' {')[1]?.split('}')[0]).toContain('calc(' + size + 'px * var(--vzf-text-scale, 1))');
  }
  expect(css).toMatch(/forced-colors: active[^}]+:focus-visible[^}]+outline: 2px solid Highlight/);
});
