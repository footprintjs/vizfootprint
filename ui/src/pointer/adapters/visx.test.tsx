// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { MarkFrame, MarkScreen } from '../../contract/locate.js';
import { attachVisx } from './visx.js';

afterEach(cleanup);

function example(changed?: () => void) {
  let read!: () => MarkFrame | undefined;
  const detach = vi.fn();
  const screen: MarkScreen = { changed, attach(fn) { read = fn; return detach; } };
  return { refs: attachVisx(screen), read: () => read(), detach };
}

const east = { key: 'private-a', label: 'East', measure: 8 };
const west = { key: 'private-b', label: 'West', measure: 3, outline: 'excluded' } as const;

describe('visx innerRef binding', () => {
  it('publishes only mounted point circles, including same-value replacements beside a line', () => {
    const changed = vi.fn();
    const { refs, read } = example(changed);
    const chart = (key: number) => (
      <svg ref={refs.root}>
        <path d="M0,0L10,10" />
        <circle key={key} ref={refs.point(east)} />
        <circle ref={refs.point(west)} />
      </svg>
    );
    const view = render(chart(1));
    const [first, second] = view.container.querySelectorAll('circle');
    refs.point({ ...east, measure: 999 });
    expect(read()?.marks).toEqual([{ ...east, outline: 'none', element: first }, { ...west, element: second }]);
    view.rerender(chart(2));
    expect(changed).toHaveBeenCalled();
    const next = read()!.marks;
    if (typeof next === 'string') throw new Error(next);
    expect(next[0]!.element).toBe(view.container.querySelector('circle'));
    expect(next[0]!.element).not.toBe(first);
    expect(next[1]!.element).toBe(second);
    view.unmount();
    expect(read()).toBeUndefined();
  });

  it('commits only mounted refs, then follows a new measurement on the same rectangle and detaches', () => {
    const changed = vi.fn();
    const { refs, read, detach } = example(changed);
    const chart = (measure: number) => (
      <svg ref={refs.root}>
        <rect ref={refs.bar({ ...east, measure })} />
        <rect ref={refs.bar(west)} />
      </svg>
    );
    const view = render(chart(8));
    const element = view.container.querySelector('svg')!;
    const [a, b] = element.querySelectorAll('rect');
    refs.bar({ ...east, measure: 999 }); // An abandoned render.
    expect(read()).toEqual({ element, marks: [
      { ...east, outline: 'none', element: a }, { ...west, element: b },
    ], omitted: 0 });
    view.rerender(chart(12));
    expect(changed).toHaveBeenCalled();
    expect(read()?.marks[0]).toEqual({ ...east, measure: 12, outline: 'none', element: a });
    view.unmount();
    expect(detach).toHaveBeenCalledTimes(1);
    expect(read()).toBeUndefined();
  });

  it('bounds work before sorting a dense chart', () => {
    const { refs, read } = example();
    refs.root(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    for (let i = 0; i < 513; i++) refs.bar(east)(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
    expect(read()?.marks).toBe('context_too_large');
    refs.root(null);
  });

  it('retains collisions for the common check, follows SVG order, and removes only the ref that retired', () => {
    const { refs, read, detach } = example();
    const a = refs.bar(east);
    const b = refs.bar({ ...east, measure: 2 });
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const first = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const second = first.cloneNode() as SVGRectElement;
    group.append(first, second);
    refs.root(group);
    b(second);
    a(first);
    expect(read()?.marks).toMatchObject([east, { ...east, measure: 2 }]);
    group.append(first);
    expect(read()?.marks).toMatchObject([{ ...east, measure: 2 }, east]);
    b(null);
    expect(read()?.marks).toMatchObject([east]);
    a(null);
    expect(read()?.marks).toEqual([]);
    refs.root(null);
    expect(detach).toHaveBeenCalledTimes(1);
  });
});

it('keeps the simple bar and point adapters distinct from numeric histogram readers', () => {
  const { refs } = example();
  // @ts-expect-error This adapter registers a displayed measure, with no bin edges.
  refs.bar({ ...east, numericBin: [1, 2] });
  // @ts-expect-error A point also has no numeric interval.
  refs.point({ ...east, numericBin: [1, 2] });
});
