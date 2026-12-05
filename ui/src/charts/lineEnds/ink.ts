import type { PlotBox } from '../scatterLabels/layout.js';

function fits(text: SVGTextElement, plot: PlotBox): boolean {
  const { x, y, width, height } = text.getBBox();
  return x >= plot.left && x + width <= plot.right && y >= plot.top && y + height <= plot.bottom;
}

/** Measure both glyph orders before paint. CSS can then select the current fit
 * when an ancestor changes dir, even before the next React update or observer. */
export function measureEndInk(group: SVGGElement | null, plot: PlotBox): void {
  if (!group) return;
  const texts = Array.from(group.querySelectorAll('text')).filter(text => typeof text.getBBox === 'function');
  if (!texts.length) return;

  const rtl = getComputedStyle(group).direction === 'rtl';
  const previousDirection = group.style.direction;
  const current = texts.map(text => fits(text, plot));
  group.style.direction = rtl ? 'ltr' : 'rtl';
  let opposite: boolean[];
  try {
    opposite = texts.map(text => fits(text, plot));
  } finally {
    group.style.direction = previousDirection;
  }

  // Keep the actual inherited CSS direction as the mounted fallback. A semantic
  // dir change switches the rule synchronously in the stock stylesheet.
  const other = group.matches(':dir(rtl)') ? 'ltr' : 'rtl';
  texts.forEach((text, i) => {
    text.setAttribute('visibility', current[i] ? 'inherit' : 'hidden');
    text.setAttribute('data-end-on-switch', (opposite[i] ? 'show-' : 'hide-') + other);
  });
}
