// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { painted } from './paint.js';

function dot() {
  return document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
}
afterEach(() => document.body.replaceChildren());

it('accepts SVG defaults and gives computed CSS precedence over presentation attributes', () => {
  const mark = dot();
  expect(painted(mark)).toBe(true);
  mark.setAttribute('fill', 'transparent');
  expect(painted(mark)).toBe(false);
  for (const fill of ['rgb(200, 0, 0)', 'rgba(0, 0, 0, .3)', 'rgb(0 0 0 / 40%)', '#abc1', '#abcdef01']) {
    mark.style.fill = fill;
    expect(painted(mark)).toBe(true);
  }
  mark.style.opacity = '0';
  expect(painted(mark)).toBe(false);
});

it.each([
  'none', 'transparent', '#1da0', '#fedcba00', 'rgba(255, 0, 0, 0)',
  'hsla(24, 25%, 50%, 0.0)', 'rgb(200 100 97 / 0%)', 'color(display-p3 1 0 0 / 0)',
])('rejects a %s fill with no visible stroke', fill => {
  const mark = dot();
  mark.style.fill = fill;
  expect(painted(mark)).toBe(false);
  mark.style.stroke = 'blue';
  expect(painted(mark)).toBe(true);
  mark.style.strokeOpacity = '0';
  expect(painted(mark)).toBe(false);
});

it('requires positive width and visible ink for a stroke-only mark', () => {
  const mark = dot();
  mark.setAttribute('fill-opacity', '0');
  mark.setAttribute('stroke', 'green');
  expect(painted(mark)).toBe(true);
  mark.setAttribute('stroke-width', '0px');
  expect(painted(mark)).toBe(false);
  mark.setAttribute('stroke-width', '2');
  mark.setAttribute('stroke', 'rgba(0,0,0,0)');
  expect(painted(mark)).toBe(false);
});
