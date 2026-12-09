// @vitest-environment jsdom
/**
 * | Case (chart, renderer and frame) | Today | After |
 * | --- | --- | --- |
 * | Known positive part, optional highlightColor | Brand fill | Requested fill on the part only |
 * | Known zero, unknown or no highlight | Muted bin, hatch or ordinary bin | Same drawing |
 * | Colour omitted | Brand fill | Same drawing |
 * The linked dashboard test exercises selection, brushing and clearing with typed and untyped rows.
 */
import { expect, it } from 'vitest';
import { ABSENT, DOORS, draw, reset, resetAfterEach } from './highlightedPart.coverage.helpers.js';
import { idNames } from '../primitives/idNames.js';

resetAfterEach();

it.each(DOORS)('only the known highlighted portion takes the requested colour through %s', (door) => {
  const marks = [1, 4, 0, ABSENT].map((sent, i) => ({ name: String(i), total: 4, sent }));
  const clear = marks.map(mark => ({ ...mark, sent: ABSENT }));
  const highlightColor = '#c35116';
  const clearMarkup = draw('histogram', door, clear).svg.outerHTML;
  reset();
  expect(idNames(draw('histogram', door, clear, { highlightColor }).svg.outerHTML)).toBe(idNames(clearMarkup));
  reset();

  const ordinary = draw('histogram', door, marks);
  expect([...ordinary.svg.querySelectorAll('.vzf-share-part')].map(part => part.getAttribute('fill')))
    .toEqual(['var(--vzf-brand)', 'var(--vzf-brand)']);
  const previous = ordinary.svg.outerHTML;
  reset();

  const { svg } = draw('histogram', door, marks, { highlightColor });
  const parts = [...svg.querySelectorAll('.vzf-share-part')];
  expect(parts.map(part => part.getAttribute('fill'))).toEqual([highlightColor, highlightColor]);
  // Restoring just the two fills must recover every bin, outline, label, hit target and hatch.
  for (const part of parts) part.setAttribute('fill', 'var(--vzf-brand)');
  expect(idNames(svg.outerHTML)).toBe(idNames(previous));
});
