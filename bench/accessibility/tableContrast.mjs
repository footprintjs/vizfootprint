import { expect } from 'vitest';
import { contrast } from '../../ui/src/theme/accent.ts';

const rgb = value => {
  expect(value).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  return value.match(/\d+/g).map(Number);
};

// Read the rendered table surfaces, including the sticky header that owns focus.
export async function checkTableContrast(page) {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const samples = await page.locator('.vzf-table-status, .vzf-table th').evaluateAll(nodes =>
      nodes.map(node => {
        const style = getComputedStyle(node);
        let surface = node;
        while (getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement;
        return {
          name: node.textContent, ink: style.color, ground: getComputedStyle(surface).backgroundColor,
          focused: node.matches(':focus-visible'), ring: style.outlineWidth,
        };
      }));
    expect(samples).toHaveLength(3);
    for (const { name, ink, ground } of samples) {
      expect(contrast(rgb(ink), rgb(ground)), colorScheme + ' ' + name).toBeGreaterThanOrEqual(4.5);
    }
    expect(parseFloat(samples.find(s => s.focused)?.ring)).toBeGreaterThanOrEqual(2);
  }
}
