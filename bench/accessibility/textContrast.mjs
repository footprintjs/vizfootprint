import { expect } from 'vitest';
import { contrast } from '../../ui/src/theme/accent.ts';

const rgb = value => {
  expect(value).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  return value.match(/\d+/g).map(Number);
};

// The examples put these labels over solid surfaces. Read the actual inherited
// ink and closest opaque backdrop. Images and overlapping marks need a separate check.
export async function checkTextContrast(page, table = false) {
  const selector = table ? '.vzf-table-status, .vzf-table th'
    : 'svg text:is(.vzf-tick, .vzf-empty-note, .vzf-undated-note, .vzf-map-minmax, .vzf-map-field)';
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const samples = await page.locator(selector).evaluateAll(nodes =>
      nodes.map(node => {
        const style = getComputedStyle(node);
        let surface = node;
        while (getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement;
        return {
          name: node.textContent, ink: node instanceof SVGElement ? style.fill : style.color,
          ground: getComputedStyle(surface).backgroundColor,
          focused: node.matches(':focus-visible'), ring: style.outlineWidth,
        };
      }));
    if (table) {
      expect(samples).toHaveLength(3);
      expect(parseFloat(samples.find(s => s.focused)?.ring)).toBeGreaterThanOrEqual(2);
    } else {
      expect(samples.length).toBeGreaterThan(0);
    }
    for (const { name, ink, ground } of samples) {
      expect(contrast(rgb(ink), rgb(ground)), colorScheme + ' ' + name).toBeGreaterThanOrEqual(4.5);
    }
  }
}
