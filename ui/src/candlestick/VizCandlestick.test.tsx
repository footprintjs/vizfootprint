// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VizCandlestick, type Candle, type CandlePlot } from './index.js';

afterEach(cleanup);

const up: Candle = { period: 'Mon', open: 25, high: 45, low: 15, close: 40 };
const down: Candle = { period: 'Tue', open: 40, high: 40, low: 20, close: 20 };
const flat: Candle = { period: 'Wed', open: 0, high: 0, low: 0, close: 0 };
const props = {
  viewId: 'prices', title: 'Price history', unit: 'USD', width: 364, height: 252,
  data: [up, down, flat], domain: [0, 50] as const,
};

it('puts each measured end on its price, even with coincident extrema or four equal values', () => {
  const { getByRole } = render(<VizCandlestick {...props}/>);
  for (const [index, label] of ['up', 'down', 'flat'].entries()) {
    const row = props.data[index]!;
    const group = getByRole('img', { name: new RegExp(row.period) });
    expect(group.getAttribute('data-direction')).toBe(label);
    expect(group.getAttribute('transform')).toBe('translate(' + (index * 100 + 50) + ' 0)');
    const marks = [...group.querySelectorAll('rect[data-field]')];
    expect(marks.map(m => m.getAttribute('data-field'))).toEqual(['open', 'high', 'low', 'close']);
    const centres = marks.map(mark => {
      const at = (name: string) => Number(mark.getAttribute(name));
      const field = mark.getAttribute('data-field') as 'open' | 'high' | 'low' | 'close';
      expect(at('width')).toBeGreaterThan(0);
      expect(at('height')).toBeGreaterThan(0);
      expect(at('y') + at('height') / 2).toBeCloseTo(200 - 4 * row[field]!);
      return at('x') + at('width') / 2;
    });
    expect(new Set(centres).size).toBe(4);
    expect(centres[0]).toBeLessThan(centres[1]!);
    expect(centres[3]).toBeGreaterThan(centres[2]!);
  }
});

it('uses one controlled toggle for clicking any endpoint, Enter and Space', () => {
  const onSelect = vi.fn();
  const draw = (selected: string | null) => <VizCandlestick {...props} onSelect={onSelect} selected={selected}/>;
  const { getByRole, rerender } = render(draw(null));
  const tue = getByRole('button', { name: /Tue.*open 40.*high 40.*low 20.*close 20 USD/ });
  expect(tue.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(tue.querySelector('[data-field="low"]')!);
  expect(tue.getAttribute('aria-pressed')).toBe('false');
  rerender(draw('Tue'));
  expect(tue.getAttribute('aria-pressed')).toBe('true');
  expect(fireEvent.keyDown(tue, { key: ' ' })).toBe(false);
  fireEvent.keyDown(tue, { key: 'ArrowLeft' });
  fireEvent.keyDown(getByRole('button', { name: /Wed/ }), { key: 'Enter' });
  expect(onSelect.mock.calls).toEqual([['Tue'], [null], ['Wed']]);
});

it('preserves gaps, shares the real plot with guides and keeps full text on abbreviated labels', () => {
  const guides = vi.fn((_plot: CandlePlot) => <line data-guide="median"/>);
  const data = [up, { ...down, high: null }, { ...flat, period: 'Wednesday on the exchange' }];
  const { container, getByRole } = render(<VizCandlestick {...props} data={data} guides={guides}/>);
  expect(getByRole('group', { name: /1 omitted/ })).toBeTruthy();
  const plot = container.querySelector('.vzf-candle-plot')!;
  expect(guides).toHaveBeenCalledWith({ width: 300, height: 200, x: [.5, 3.5], y: [0, 50] });
  expect(plot.querySelector('[data-guide]')!.parentNode).toBe(plot);
  const header = container.querySelector('svg > text')!;
  expect(header.textContent).toBe('1 omitted · USD');
  expect(Number(header.getAttribute('x')) + Number(header.getAttribute('textLength'))).toBe(90);
  expect(plot.querySelector('[data-period="Tue"]')).toBeNull();
  expect(plot.querySelectorAll('[data-axis-orient="bottom"] text')).toHaveLength(3);
  expect(plot.querySelector('[data-axis-orient="bottom"] title')?.textContent).toBe(data[2]!.period);
  expect(getByRole('img', { name: /Wednesday/ }).getAttribute('transform')).toBe('translate(250 0)');
});

it('rejects unreadable layouts and domains without mounting guides or inventing readings', () => {
  const guides = vi.fn();
  const { getByRole, rerender, container } = render(<VizCandlestick {...props} width={NaN} guides={guides}/>);
  expect(getByRole('status').textContent).toMatch(/room/);
  for (const invalid of [{ width: 170 }, { height: 100 }]) {
    rerender(<VizCandlestick {...props} {...invalid} guides={guides}/>);
    expect(getByRole('status').textContent).toMatch(/room/);
  }
  for (const domain of [[NaN, 12], [5, Infinity], [-1e308, 1e308], [2, 2], [5, 3]] as const) {
    rerender(<VizCandlestick {...props} domain={domain} guides={guides}/>);
    expect(getByRole('status').textContent).toMatch(/finite and increasing/);
  }
  rerender(<VizCandlestick {...props} domain={[0, Number.MIN_VALUE]} guides={guides}/>);
  expect(getByRole('status').textContent).toMatch(/too small/);
  expect(container.querySelector('svg')).toBeNull();
  expect(guides).not.toHaveBeenCalled();
});

it('ignores malformed cells, missing periods and out-of-domain candles without invoking getters', () => {
  const read = vi.fn(() => 45);
  const data = [
    up, { ...up, period: ' ' }, { ...up, period: 'x'.repeat(151) }, { ...up, period: 'A', close: NaN },
    { ...up, period: 'B', high: 38 }, { ...up, period: 'C', low: 26 }, { ...up, period: 'D', low: -1 },
    { ...up, period: 'E', high: 52 }, Object.defineProperty({ ...up, period: 'F' }, 'high', { get: read }),
  ];
  const { getByRole, getAllByRole, rerender } = render(<VizCandlestick {...props} width={640} data={data}/>);
  expect(getAllByRole('img')).toHaveLength(1);
  expect(getByRole('group').getAttribute('aria-label')).toContain('8 omitted');
  expect(read).not.toHaveBeenCalled();
  rerender(<VizCandlestick {...props} data={[]}/>);
  expect(getByRole('status').textContent).toContain('No complete periods');
  rerender(<VizCandlestick {...props} data={[up, { ...up, period: ' Mon ', low: null }]}/>);
  expect(getByRole('status').textContent).toContain('Duplicate periods');
});
