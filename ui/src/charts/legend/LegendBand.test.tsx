// @vitest-environment jsdom
/**
 * THE LEGEND BAND, by itself and under the line: hidden when it says nothing its
 * marks do not, a list when its entries carry names, a toolbar of toggle buttons
 * (one tab stop) when they carry a press; sentences on their own rows under it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { VizLine, type BandLinePoint } from '../VizLine.js';
import { LEGEND_ROW, LegendBand, layoutLegend, type LegendItem } from './index.js';

afterEach(cleanup);

function band(items: readonly LegendItem[], notes?: readonly string[]) {
  const layout = layoutLegend(items.map((i) => i.text), 200);
  const { container } = render(<svg><LegendBand className="mine" label="keys" items={items} layout={layout.items} left={10} top={20} {...(notes === undefined ? {} : { notes })} /></svg>);
  return { g: container.querySelector('g.vzf-legend.mine')!, layout };
}

describe('the band', () => {
  it('with no press and no names it is hidden from assistive technology', () => {
    const { g } = band([{ key: 'a', text: 'a', ink: 'red' }]);
    expect(g.getAttribute('aria-hidden')).toBe('true');
    expect(g.hasAttribute('role')).toBe(false);
  });

  it('with names it is a list; an entry without its own name is read by its words', () => {
    const { g } = band([{ key: 'a', text: 'a · 1', ink: 'red', name: 'a (1 point)' }, { key: 'b', text: 'b · 2' }]);
    expect(g.getAttribute('role')).toBe('list');
    expect(g.getAttribute('aria-label')).toBe('keys');
    expect([...g.querySelectorAll('[role="listitem"]')].map((e) => e.getAttribute('aria-label'))).toEqual(['a (1 point)', 'b · 2']);
    // an entry with no ink draws no swatch
    expect(g.querySelectorAll('rect')).toHaveLength(1);
  });

  it('draws each sentence on its own row under the entries', () => {
    const { g, layout } = band([{ key: 'a', text: 'a', ink: 'red', name: 'a' }], ['one', 'two']);
    const rows = layout.items.length;
    expect([...g.querySelectorAll('.vzf-legend-note')].map((t) => [t.textContent, Number(t.getAttribute('y'))])).toEqual([
      ['one', 20 + rows * LEGEND_ROW + 7.5], ['two', 20 + (rows + 1) * LEGEND_ROW + 7.5],
    ]);
    expect(band([], ['alone']).g.querySelector('.vzf-legend-note')!.getAttribute('y')).toBe(String(20 + 7.5));
  });

  it('is laid out by the room its words take, and drawn as much larger, where a legend says so', () => {
    const items: LegendItem[] = [{ key: 'a', text: 'ab', ink: 'red', action: { label: 'a', pressed: false, activate: vi.fn() } }, { key: 'b', text: 'cd', line: { className: 'x', dash: '' } }];
    const plain = layoutLegend(['ab', 'cd'], 80), wide = layoutLegend(['ab', 'cd'], 80, 12, (name) => name.length * 2);
    expect([plain, wide].map((layout) => layout.items.map(({ row, width }) => [row, width]))).toEqual([[[0, 24.8], [0, 24.8]], [[0, 37.6], [1, 37.6]]]);
    const { container } = render(<svg><LegendBand className="mine" items={items} layout={wide.items} left={10} top={20} scale={2} /></svg>);
    expect([...container.querySelectorAll('g.mine > g')].map((entry) => [entry.getAttribute('transform'), entry.querySelector('text')!.getAttribute('y')])).toEqual([['translate(10, 20)', '15'], [`translate(10, ${20 + 2 * LEGEND_ROW})`, '15']]);
    expect([container.querySelector('.vzf-key-hit')!.getAttribute('height'), container.querySelector('line')!.getAttribute('y1')]).toEqual(['24', '8.5']);
  });

  it('draws a double line as a wide stroke with a thinner one over it, and any other line as one', () => {
    const { g } = band([{ key: 'a', text: 'a', line: { className: 'one', dash: '4 3' } }, { key: 'b', text: 'b', line: { className: 'wide', dash: '', gap: 'thin' } }]);
    const strokes = [...g.children].map((entry) => [...entry.querySelectorAll('line')]);
    expect(strokes.map((each) => each.map((line) => line.getAttribute('class')))).toEqual([['one'], ['wide', 'thin']]);
    const [wide, thin] = strokes[1]!.map((line) => ['x1', 'y1', 'x2', 'y2'].map((at) => line.getAttribute(at)));
    expect(thin).toEqual(wide);
  });

  it('two sentences that read alike are two rows, each with a key of its own', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { g } = band([{ key: 'a', text: 'a', ink: 'red', name: 'a' }], ['same', 'same']);
    expect([...g.querySelectorAll('.vzf-legend-note')].map((t) => t.textContent)).toEqual(['same', 'same']);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('in a toolbar an entry with a name and no press is a named image, no button and no tab stop', () => {
    const { g } = band([
      { key: 'a', text: 'a · 1', ink: 'red', action: { label: 'select a (1 point)', pressed: false, activate: vi.fn() } },
      { key: 'more', text: 'and 2 more · 5', name: 'and 2 more groups (5 points)' },
      { key: 'plain', text: 'all' },
    ]);
    expect(g.getAttribute('role')).toBe('toolbar');
    expect(within(g as unknown as HTMLElement).getAllByRole('button')).toHaveLength(1);
    const more = within(g as unknown as HTMLElement).getByRole('img', { name: 'and 2 more groups (5 points)' });
    expect(more.hasAttribute('tabindex')).toBe(false);
    // an entry with neither says its words and nothing more
    expect(g.querySelectorAll('[role="img"]')).toHaveLength(1);
  });
});

describe('the line draws its series with it', () => {
  const points: BandLinePoint[] = [true, false].flatMap((value, index) =>
    ['A', 'B'].map((category, offset) => ({ category, series: String(value), seriesValue: value, value: index * 5 + offset })));

  it('its key is one tab stop with arrows inside, as the scatter\'s', () => {
    const emit = vi.fn();
    const { container } = render(<VizLine data={points} encoding={{ x: 'slot', y: 'score', color: 'team' }} selectSeries onEmit={emit} />);
    const legend = container.querySelector('.vzf-line-legend')!;
    expect(legend.getAttribute('role')).toBe('toolbar');
    const buttons = within(legend as HTMLElement).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('tabindex'))).toEqual(['0', '-1']);
    buttons[0]!.focus();
    fireEvent.keyDown(buttons[0]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(buttons[1]!, { key: 'Enter' });
    expect(emit.mock.calls).toEqual([[{ rawValue: false, encoding: { kind: 'point', field: 'team' } }]]);
  });

  it('an entry with no series name says "all" and takes no press', () => {
    const data: BandLinePoint[] = [{ category: 'A', value: 1, series: 'East' }, { category: 'B', value: 2 }];
    const { container } = render(<VizLine data={data} encoding={{ x: 'slot', y: 'score', color: 'team' }} selectSeries onEmit={vi.fn()} />);
    const legend = container.querySelector('.vzf-line-legend')!;
    expect([...legend.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['East', 'all']);
    expect(within(legend as HTMLElement).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Select series East']);
  });
});
