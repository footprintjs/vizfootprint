// @vitest-environment jsdom
import { useLayoutEffect, useRef } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DataTime, type DataTimeProps } from './index.js';

afterEach(cleanup);

const base = { label: 'Academic year', periods: [2017, 2020, 2024], value: 2020 };
const key = (slider: HTMLElement, key: string) => fireEvent.keyDown(slider, { key });

it('previews by keyboard, asks once and waits for the controlled value, including refusal and undo', () => {
  const log: unknown[] = [];
  const draw = (value: number) => <DataTime {...base} value={value} format={p => 'AY ' + p}
    onPreview={p => log.push(['preview', p])} onCommit={p => log.push(['commit', p])}/>;
  const view = render(draw(2020));
  const slider = view.getByRole('slider', { name: 'Academic year', description: /Enter to apply/ });
  const text = () => slider.getAttribute('aria-valuetext');
  expect(text()).toBe('AY 2020');
  key(slider, 'End');
  key(slider, 'ArrowRight');
  expect(text()).toBe('AY 2024 (preview)');
  expect(log).toEqual([['preview', 2024]]);
  key(slider, 'Enter');
  key(slider, 'Enter');
  expect(log).toEqual([['preview', 2024], ['preview', null], ['commit', 2024]]);
  expect(text()).toBe('AY 2020');
  key(slider, 'ArrowUp');
  key(slider, 'Enter');
  expect(log.slice(3)).toEqual(log.slice(0, 3));
  view.rerender(draw(2024));
  expect(text()).toBe('AY 2024');
  view.rerender(draw(2020));
  expect(text()).toBe('AY 2020');
  expect(log).toHaveLength(6);
});

it('returns to the current period on cancel, blur or stepping back, and releases on unmount', () => {
  const onPreview = vi.fn(), onCommit = vi.fn();
  const view = render(<DataTime {...base} onPreview={onPreview} onCommit={onCommit}/>);
  const slider = view.getByRole('slider');
  key(slider, 'PageUp');
  key(slider, 'ArrowDown');
  key(slider, 'Enter');
  key(slider, 'PageDown');
  expect(key(slider, 'Escape')).toBe(false);
  expect(key(slider, 'Escape')).toBe(true);
  key(slider, 'ArrowLeft');
  fireEvent.blur(slider);
  key(slider, 'End');
  fireEvent.blur(window);
  key(slider, 'Home');
  view.unmount();
  expect(onPreview.mock.calls.flat()).toEqual([2024, null, 2017, null, 2017, null, 2024, null, 2017, null]);
  expect(onCommit).not.toHaveBeenCalled();
});

it('leaves host shortcuts alone and prevents modified arrows from committing a native change', () => {
  const onCommit = vi.fn();
  const view = render(<DataTime {...base} onCommit={onCommit}/>);
  const slider = view.getByRole('slider');
  expect(key(slider, 'Tab')).toBe(true);
  expect(fireEvent.keyDown(slider, { key: 'a', metaKey: true })).toBe(true);
  expect(fireEvent.keyDown(slider, { key: 'ArrowDown', ctrlKey: true })).toBe(false);
  expect(fireEvent.keyDown(slider, { key: 'ArrowUp', altKey: true })).toBe(false);
  expect(onCommit).not.toHaveBeenCalled();
  key(slider, 'Home');
  key(slider, 'Enter');
  expect(onCommit.mock.calls).toEqual([[2017]]);
});

it('accepts direct slider changes without a pointer and preserves the typed value', () => {
  const onCommit = vi.fn();
  const view = render(<DataTime label="Period" periods={[0, '0']} value={0}
    format={p => typeof p + p} onCommit={onCommit}/>);
  const slider = view.getByRole('slider');
  fireEvent.change(slider, { target: { value: '1' } });
  expect(onCommit.mock.calls).toEqual([['0']]);
  expect(slider.getAttribute('aria-valuetext')).toBe('number0');
  key(slider, 'End');
  fireEvent.change(slider, { target: { value: '0' } });
  expect(slider.getAttribute('aria-valuetext')).toBe('number0');
  slider.setAttribute('max', '3');
  fireEvent.change(slider, { target: { value: '2' } });
  expect(onCommit).toHaveBeenCalledTimes(1);
});

it.each<Partial<DataTimeProps>>([
  { periods: [] }, { label: ' ' }, { periods: [2020, 2020] }, { value: 2014 },
  { periods: [2020, ' '] }, { periods: [2020, Infinity] }, { periods: [2020, '2020'] },
  { format: () => ' ' },
])('leaves an ambiguous or unavailable period unselected (%o)', change => {
  const view = render(<DataTime {...base} {...change} onCommit={vi.fn()}/>);
  expect(view.queryByRole('slider')).toBeNull();
  expect(view.getByRole('status').textContent).toContain('Period unavailable');
});

it.each([{ periods: [2020] }, { disabled: true }])('disables a locked scale (%o)', change => {
  const onCommit = vi.fn();
  const view = render(<DataTime {...base} {...change} onCommit={onCommit}/>);
  const slider = view.getByRole('slider');
  expect(slider.hasAttribute('disabled')).toBe(true);
  key(slider, 'End');
  key(slider, 'Enter');
  fireEvent.change(slider, { target: { value: 0 } });
  expect(onCommit).not.toHaveBeenCalled();
});

it('never projects a stale index on the first render of a shorter domain', () => {
  const observed: (string | null)[] = [];
  const onCommit = vi.fn();
  function Read({ periods }: { periods: number[] }) {
    const box = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
      observed.push(box.current!.querySelector('input')!.getAttribute('aria-valuetext'));
    });
    return <div ref={box}><DataTime {...base} periods={periods} onCommit={onCommit}/></div>;
  }
  const view = render(<Read periods={base.periods}/>);
  key(view.getByRole('slider'), 'End');
  view.rerender(<Read periods={[2017, 2020]}/>);
  expect(observed).toEqual(['2020', '2020']);
  key(view.getByRole('slider'), 'Enter');
  expect(onCommit).not.toHaveBeenCalled();
});
