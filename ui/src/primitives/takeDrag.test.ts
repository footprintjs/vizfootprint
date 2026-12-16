// @vitest-environment jsdom
/** What a real browser does with the drag is `./drag.browser.test.ts`. */
import { afterEach, expect, it } from 'vitest';
import { startsDrag, takeDrag } from './takeDrag.js';

afterEach(() => document.body.replaceChildren());

/** Does the browser still get to start `type` from `node`? */
const starts = (node: EventTarget, type: string): boolean => node.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
const pointer = (node: EventTarget, type: string, pointerId: number): boolean =>
  node.dispatchEvent(Object.assign(new Event(type, { bubbles: true, composed: true }), { pointerId }));
function chart(parent: ParentNode = document.body): Element {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  parent.append(svg);
  return svg;
}

it.each(['pointerup', 'pointercancel', 'pointerdown'])('the browser starts no selection and no drag from the press until a %s of its pointer, wherever that lands', (end) => {
  const svg = chart();
  const beside = document.body.appendChild(document.createElement('p'));
  expect([starts(svg, 'selectstart'), starts(svg, 'dragstart')]).toEqual([true, true]);
  takeDrag({ pointerId: 1, currentTarget: svg });
  expect([starts(svg, 'selectstart'), starts(svg, 'dragstart'), starts(beside, 'selectstart')]).toEqual([false, false, false]);
  // another finger that lifts ends nothing
  pointer(svg, 'pointerup', 2);
  expect(starts(svg, 'dragstart')).toBe(false);
  pointer(beside, end, 1);
  expect([starts(svg, 'selectstart'), starts(svg, 'dragstart'), starts(beside, 'selectstart')]).toEqual([true, true, true]);
});

it('two fingers each hold until they lift', () => {
  const svg = chart();
  takeDrag({ pointerId: 1, currentTarget: svg });
  takeDrag({ pointerId: 2, currentTarget: svg });
  pointer(svg, 'pointerup', 1);
  expect(starts(svg, 'selectstart')).toBe(false);
  pointer(svg, 'pointerup', 2);
  expect(starts(svg, 'selectstart')).toBe(true);
});

it('holds inside a shadow tree, whose selection the page never hears of', () => {
  const host = document.body.appendChild(document.createElement('div'));
  const svg = chart(host.attachShadow({ mode: 'open' }));
  takeDrag({ pointerId: 1, currentTarget: svg });
  expect(starts(svg, 'selectstart')).toBe(false);
  pointer(document.body, 'pointerup', 1);
  expect(starts(svg, 'selectstart')).toBe(true);
});

it.each([
  ['the first button', { button: 0, ctrlKey: false }, true],
  ['the first button with Ctrl, a Mac’s menu', { button: 0, ctrlKey: true }, false],
  ['the wheel', { button: 1, ctrlKey: false }, false],
  ['the second button', { button: 2, ctrlKey: false }, false],
])('a press with %s', (_, press, starts) => {
  expect(startsDrag(press)).toBe(starts);
});
