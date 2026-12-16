// @vitest-environment jsdom
/**
 * ONE DRAG IS ONE POINTER'S (`./takeDrag.ts` · `heldByAnother`), wherever the library reads a drag for itself:
 * the brush (`./brush.tsx`), a run of bars (`../charts/VizBar.tsx`), the time bar's rail and a cockpit chart's grip.
 *
 * | while one finger draws, another one …      | before                                       | now                        |
 * |--------------------------------------------|----------------------------------------------|----------------------------|
 * | taps the chart                             | the range was dropped, or a clear landed     | nothing; the first goes on |
 * | presses, moves and lifts                   | a range nobody drew, from one to the other   | the same                   |
 * | is taken away by the browser               | the first finger's range was dropped         | the same                   |
 *
 * With real fingers in a real browser: `./drag.browser.test.ts`.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { CommitView } from '../adapter/types.js';
import { VizBar } from '../charts/VizBar.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizLine } from '../charts/VizLine.js';
import { VizScatter } from '../charts/VizScatter.js';
import { VizCockpit } from '../layout/VizCockpit.js';
import { RawBar } from '../time/rawBar.test.helper.js';

/** jsdom has no pointer capture. A browser's: the element hears the pointer until it lifts. */
const held = new Map<number, Element>();
beforeAll(() => {
  Object.assign(Element.prototype, {
    setPointerCapture(this: Element, id: number) { held.set(id, this); },
    hasPointerCapture(this: Element, id: number) { return held.get(id) === this; },
  });
});
afterAll(() => {
  for (const name of ['setPointerCapture', 'hasPointerCapture']) Reflect.deleteProperty(Element.prototype, name);
});
afterEach(() => {
  cleanup();
  held.clear();
});

/** One finger: jsdom has no PointerEvent either, so each event is a MouseEvent of that type with the finger's id. */
function finger(pointerId: number) {
  const send = (type: string) => (on: Element, clientX = 0): void => {
    fireEvent(on, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 100 }), { pointerId }));
    if (type === 'pointerup' || type === 'pointercancel') held.delete(pointerId);
  };
  return { press: send('pointerdown'), move: send('pointermove'), lift: send('pointerup'), taken: send('pointercancel'), leave: send('pointerout') };
}

const size = { width: 520, height: 300 };
const CHARTS: readonly (readonly [string, (onEmit: (emission: { rawValue: unknown }) => void) => ReactElement])[] = [
  ['a scatter', (onEmit) => <VizScatter data={[1, 5, 9].map((x) => ({ id: String(x), x, y: x }))} {...size} onEmit={onEmit} />],
  ['a line', (onEmit) => <VizLine data={[1, 2, 3, 4, 5].map((at) => ({ at, value: at }))} dateField="at" {...size} onEmit={onEmit} />],
  ['a histogram', (onEmit) => <VizHistogram data={[0, 1, 2, 3, 4].map((x0) => ({ x0, x1: x0 + 1, count: x0 + 1 }))} {...size} onEmit={onEmit} />],
  ['a bar chart', (onEmit) => <VizBar data={['a', 'b', 'c', 'd', 'e'].map((category, i) => ({ category, count: i + 1 }))} {...size} onEmit={onEmit} />],
];

/** What a second finger does on the chart while the first one draws. */
const SECOND: readonly (readonly [string, (second: ReturnType<typeof finger>, on: Element, svg: Element) => void])[] = [
  ['taps it', (second, on) => { second.press(on, 450); second.lift(on, 450); }],
  ['draws a range of its own', (second, on, svg) => { second.press(on, 450); second.move(svg, 350); second.lift(svg, 350); }],
  ['is taken away by the browser', (second, on) => { second.press(on, 450); second.taken(on, 450); }],
  ['moves over it and leaves', (second, _, svg) => { second.move(svg, 480); second.leave(svg, 480); }],
];

describe.each(CHARTS)('%s', (_, chart) => {
  /** Draw the chart; hand back what it lands, and the element a press at either side of it falls on. */
  const draw = () => {
    const onEmit = vi.fn();
    const { container } = render(chart(onEmit));
    const svg = container.querySelector('svg.vzf-chart')!;
    const bars = [...svg.querySelectorAll('[role="button"][aria-label^="select "]')];
    const [left = svg, right = svg] = svg.classList.contains('vzf-bar') ? [bars[0]!, bars[4]!] : [];
    return { svg, left, right, landed: () => onEmit.mock.calls.map(([emission]) => emission.rawValue as unknown) };
  };
  const alone = (): unknown => {
    const { svg, left, landed } = draw();
    const one = finger(1);
    one.press(left, 80);
    one.move(svg, 300);
    one.lift(svg, 300);
    const [range, ...more] = landed();
    expect(more).toEqual([]);
    cleanup();
    return range;
  };

  it.each(SECOND)('lands the range the first finger draws while a second one %s', (_does, act) => {
    const range = alone();
    expect(range).toBeTruthy();
    const { svg, left, right, landed } = draw();
    const one = finger(1);
    one.press(left, 80);
    one.move(svg, 200);
    act(finger(2), right, svg);
    expect(landed()).toEqual([]);
    one.move(svg, 300);
    one.lift(svg, 300);
    expect(landed()).toEqual([range]);
  });

  it('draws the next range after a press whose release was never seen', () => {
    const range = alone();
    const { svg, left, right, landed } = draw();
    const lost = finger(1);
    lost.press(right, 450);
    lost.move(svg, 400);
    held.clear();
    const next = finger(2);
    next.press(left, 80);
    next.move(svg, 300);
    next.lift(svg, 300);
    expect(landed()).toEqual([range]);
  });
});

it('a finger that rests on a bar is a tap: a second one draws its own run, and the first one’s lift lands nothing', () => {
  const onEmit = vi.fn();
  const { container } = render(<VizBar data={['a', 'b', 'c', 'd', 'e'].map((category, i) => ({ category, count: i + 1 }))} {...size} onEmit={onEmit} />);
  const svg = container.querySelector('svg.vzf-chart')!;
  const bars = [...svg.querySelectorAll('[role="button"][aria-label^="select "]')];
  const [one, two] = [finger(1), finger(2)];
  one.press(bars[0]!, 80);
  two.press(bars[4]!, 480);
  two.move(svg, 390);
  one.move(svg, 200);
  one.lift(svg, 200);
  expect(onEmit).not.toHaveBeenCalled();
  two.lift(svg, 390);
  expect(onEmit.mock.calls).toEqual([[{ rawValue: { values: ['d', 'e'] }, encoding: { kind: 'match', field: 'category' } }]]);
});

it('the time bar follows the finger that pressed it, and no other', () => {
  const commits = Array.from({ length: 11 }, (_, i): CommitView => ({ id: String(i), parent: i ? String(i - 1) : null, viewId: 'v', kind: 'point', field: 'x', value: i, actor: 'user', label: 'step', onBranch: true, isCursor: i === 10, isHead: i === 10 }));
  const onSeek = vi.fn();
  const { container } = render(<RawBar commits={commits} head="10" cursor="10" viewingPast={false} onSeek={onSeek} onReturnToNow={() => undefined} />);
  const rail = container.querySelector('[role="slider"]')!;
  container.querySelector('.vzf-rail-track')!.getBoundingClientRect = () => ({ left: 0, width: 1000, top: 0, height: 44, right: 1000, bottom: 44, x: 0, y: 0, toJSON: () => ({}) });
  const sought = (): unknown[] => onSeek.mock.calls.map(([id]) => id as unknown);
  const [one, two] = [finger(1), finger(2)];
  one.press(rail, 200);
  two.press(rail, 800);
  two.move(rail, 700);
  two.lift(rail, 700);
  one.move(rail, 300);
  one.lift(rail, 300);
  one.move(rail, 400);
  expect(sought()).toEqual(['2', '3']);
  // a press whose release was never seen holds nothing
  one.press(rail, 500);
  held.clear();
  two.press(rail, 600);
  two.move(rail, 700);
  expect(sought()).toEqual(['2', '3', '5', '6', '7']);
});

it('a chart of the cockpit is carried by the finger that took its grip, and no other', () => {
  const onLayoutChange = vi.fn();
  const charts = ['a', 'b', 'c', 'd'].map((id) => ({ id, render: () => <svg /> }));
  const { container } = render(<VizCockpit charts={charts} layout={{ preset: 'flow', order: [], focusId: null }} onLayoutChange={onLayoutChange} />);
  const cell = (id: string): Element => container.querySelector(`[data-chart="${id}"]`)!;
  const grip = (id: string): Element => cell(id).querySelector('[data-vzf="drag-handle"]')!;
  const marked = (name: string): (string | null)[] => [...container.querySelectorAll(`.${name}`)].map((c) => c.getAttribute('data-chart'));
  const [one, two] = [finger(1), finger(2)];
  one.press(grip('a'));
  one.move(cell('c'));
  two.press(grip('d'));
  two.move(cell('b'));
  expect([marked('vzf-dragging'), marked('vzf-drop-target')]).toEqual([['a'], ['c']]);
  two.lift(cell('b'));
  two.press(grip('d'));
  two.taken(cell('b'));
  expect(onLayoutChange).not.toHaveBeenCalled();
  one.lift(cell('c'));
  expect(onLayoutChange.mock.calls).toEqual([[{ order: ['b', 'c', 'a', 'd'] }]]);
  // a grip whose release was never seen holds nothing
  one.press(grip('a'));
  held.clear();
  two.press(grip('d'));
  two.lift(cell('a'));
  expect(onLayoutChange.mock.calls.slice(1)).toEqual([[{ order: ['d', 'a', 'b', 'c'] }]]);
});
