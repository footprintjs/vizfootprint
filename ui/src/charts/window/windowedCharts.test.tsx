// @vitest-environment jsdom
/**
 * THE WINDOW, DRAWN BY THE TWO CHARTS THAT TAKE ONE (`./README.md`).
 *
 * | chart      | case                                      | what is pinned                                                        |
 * |------------|-------------------------------------------|-----------------------------------------------------------------------|
 * | VizScatter | 60 generated windows on x, y or both      | every point is still drawn; each sits inside the plot box exactly when its value is in the window, where a linear map of the window onto the box puts it (an oracle that does not read the chart's scale) |
 * | VizScatter | no window, or `window={undefined}`        | the same markup, no clip, no note                                     |
 * | VizScatter | a window and `onWindow`                   | the words, a reset that records `{}`                                  |
 * | VizScatter | a window that cannot be drawn             | said, and the whole range drawn                                       |
 * | VizScatter | a legend under a window                   | the counts are the counts without one: a clipped point is painted     |
 * | VizLine    | a window on a run of dates                | every dot drawn, the clip, ticks only inside, the day in the words    |
 * | VizLine    | date and value fields declared            | every dot drawn; marks inside said as shown, none inside said so      |
 * | VizLine    | a window on y, or on a band               | said as not drawn; no clip                                            |
 * | renderer   | `RenderState.window` on a scatter / line  | drawn, and the reset is `callbacks.navigate({})`                      |
 * | scatter, logarithmic scatter, line over dates | 300 generated windows, the chart as the oracle | the pointer (`placementOf`) offers a drag exactly when the chart draws the window, and answers `no-place-known` when the chart says it could not draw it |
 * | VizScatter | an agent's window and its reset, placed by the pointer (`placementOf`) | the chart answers the drag with the box between the bounds; the reset's selector finds the reset control |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VizScatter, type ScatterDatum } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { withoutWindowKeys } from './windowKeys.coverage.helpers.js';
import { lineRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type RendererCallbacks, type RenderRow } from '../../contract/index.js';
import { locatePort } from '../../contract/locate.js';
import { placementOf, type RecordedAct, type ViewOnScreen } from '../../pointer/index.js';

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

/** A small seeded generator (mulberry32), so a failing case names its seed. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const box = (clip: Element) => {
  const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(clip.getAttribute(k)));
  return { left: x!, top: y!, right: x! + w!, bottom: y! + h! };
};

describe('VizScatter draws a window, clipped, never filtered', () => {
  it('60 generated windows: every point drawn, and inside the plot exactly where the window puts it', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const r = rng(seed);
      const int = (n: number) => Math.floor(r() * n);
      const data: ScatterDatum[] = Array.from({ length: 5 + int(20) }, (_, i) => ({ id: `p${i}`, x: int(101), y: int(101) }));
      const pick = () => {
        const a = int(100);
        return [a, a + 1 + int(100 - a)] as [number, number];
      };
      const which = seed % 3;
      const window = { ...(which !== 1 ? { x: pick() } : {}), ...(which !== 0 ? { y: pick() } : {}) };
      const { container, unmount } = render(<VizScatter data={data} xField="x" yField="y" width={520} height={340} window={window} />);
      const dots = [...container.querySelectorAll('circle.vzf-dot')];
      expect(dots, `seed ${seed}`).toHaveLength(data.length);
      const plot = box(container.querySelector('svg.vzf-window-clip')!);
      for (const dot of dots) {
        const d = data.find((p) => dot.querySelector('title')!.textContent!.startsWith(`${p.id} `))!;
        const cx = Number(dot.getAttribute('cx'));
        const cy = Number(dot.getAttribute('cy'));
        if (window.x !== undefined) {
          const [lo, hi] = window.x;
          expect(cx, `seed ${seed} ${d.id}`).toBeCloseTo(plot.left + ((d.x - lo) / (hi - lo)) * (plot.right - plot.left), 6);
          expect(cx >= plot.left - 1e-9 && cx <= plot.right + 1e-9, `seed ${seed} ${d.id}`).toBe(d.x >= lo && d.x <= hi);
        }
        if (window.y !== undefined) {
          const [lo, hi] = window.y;
          expect(cy, `seed ${seed} ${d.id}`).toBeCloseTo(plot.bottom - ((d.y - lo) / (hi - lo)) * (plot.bottom - plot.top), 6);
          expect(cy >= plot.top - 1e-9 && cy <= plot.bottom + 1e-9, `seed ${seed} ${d.id}`).toBe(d.y >= lo && d.y <= hi);
        }
      }
      // the chart says so exactly when no point falls inside the window (an oracle over the data, not the chart)
      const inside = data.some((d) => (window.x === undefined || (d.x >= window.x[0] && d.x <= window.x[1])) && (window.y === undefined || (d.y >= window.y[0] && d.y <= window.y[1])));
      expect(container.querySelector('.vzf-window-words')!.textContent!.includes('no mark falls inside this window'), `seed ${seed}`).toBe(!inside);
      unmount();
    }
  });

  it.each([
    ['fully outside the data', { x: [1000, 2000] as [number, number] }, 'showing x 1000 – 2000; nothing is filtered; no mark falls inside this window'],
    ['wider than the data', { x: [-1000, 1000] as [number, number], y: [-50, 50] as [number, number] }, 'showing x -1000 – 1000 and y -50 – 50; nothing is filtered'],
    ['two bounds one axis format would print alike', { x: [10.0001, 10.0002] as [number, number] }, 'showing x 10.0001 – 10.0002; nothing is filtered; no mark falls inside this window'],
  ])('a window %s is said as it is, never as a zoom', (_name, window, words) => {
    const { container } = render(<VizScatter data={DATA} xField="x" yField="y" window={window} />);
    expect(container.querySelectorAll('circle.vzf-dot')).toHaveLength(DATA.length);
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe(words);
  });

  it('says the view’s note beside the window', () => {
    const { container } = render(<VizScatter data={DATA} xField="x" yField="y" window={{ x: [20, 80] }} windowNote={'the y window was set on "w"; y shows "y" now, so it is not applied'} />);
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe('showing x 20 – 80; nothing is filtered; the y window was set on "w"; y shows "y" now, so it is not applied');
  });

  const DATA: ScatterDatum[] = [
    { id: 'a', x: 10, y: 1 },
    { id: 'b', x: 50, y: 2 },
    { id: 'c', x: 90, y: 3 },
  ];

  it('with no window the markup is what it was: no clip, no note; a chart that can record one adds its keyboard control and says two fingers are its own', () => {
    const without = render(<VizScatter data={DATA} xField="x" yField="y" />).container.innerHTML;
    cleanup();
    expect(render(<VizScatter data={DATA} xField="x" yField="y" window={undefined} />).container.innerHTML).toBe(without);
    cleanup();
    const absent = render(<VizScatter data={DATA} xField="x" yField="y" window={undefined} onWindow={() => {}} />).container;
    expect(absent.querySelector('.vzf-window-clip, .vzf-window-note')).toBeNull();
    // the control is one more thing in the root, so the root is a group (an image's children are presentational)
    expect(absent.querySelector('svg.vzf-scatter')!.getAttribute('role')).toBe('group');
    expect(withoutWindowKeys(absent).innerHTML.replace('role="group"', 'role="img"').replace(' data-vzf-drag="pinch"', '')).toBe(without);
  });

  it('says the window in its own words and in its name, with a reset that records the whole range', () => {
    const onWindow = vi.fn();
    const { container } = render(<VizScatter data={DATA} xField="x" yField="y" window={{ x: [20, 80] }} onWindow={onWindow} />);
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe('showing x 20 – 80; nothing is filtered');
    expect(container.querySelector('svg.vzf-scatter')!.getAttribute('aria-label')).toContain(' — showing x 20 – 80; nothing is filtered');
    fireEvent.click(screen.getByRole('button', { name: 'Reset the window: show the whole range' }));
    expect(onWindow).toHaveBeenCalledWith({});
  });

  it('says a window it cannot draw and draws the whole range', () => {
    const { container } = render(<VizScatter data={DATA} xField="x" yField="y" window={{ x: ['2026-01-01', '2026-02-01'] }} />);
    expect(container.querySelector('svg.vzf-window-clip')).toBeNull();
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe('a window on x could not be drawn, so the whole range is shown');
  });

  it('a legend counts the same under a window: a point outside it is clipped, still painted, so still counted', () => {
    const grouped = DATA.map((d, i) => ({ ...d, category: i === 0 ? 'East' : 'West' }));
    const texts = (c: Element) => [...c.querySelectorAll('.vzf-scatter-legend text')].map((t) => t.textContent);
    const whole = texts(render(<VizScatter data={grouped} xField="x" yField="y" legend />).container);
    cleanup();
    const zoomed = texts(render(<VizScatter data={grouped} xField="x" yField="y" legend window={{ x: [40, 100] }} />).container);
    expect(whole.slice(0, 2)).toEqual(['East · 1', 'West · 2']);
    expect(zoomed).toEqual(whole);
  });
});

describe('from an agent\'s window to the place a pointer shows it at', () => {
  const act = (window: unknown): RecordedAct => ({ verb: 'navigate', viewId: 'dots', window, cause: {} }) as unknown as RecordedAct;
  const DATA: ScatterDatum[] = [{ id: 'a', x: 10, y: 10 }, { id: 'b', x: 50, y: 40 }, { id: 'c', x: 90, y: 80 }];

  it('a window on x is a drag between where its two bounds stand, down the whole plot; its reset is the chart\'s reset control', () => {
    const port = locatePort();
    const onWindow = vi.fn();
    const chart = (window?: { x: [number, number] }): JSX.Element => (
      <div id="dots"><VizScatter viewId="dots" data={DATA} xField="x" yField="y" domain={{ x: [0, 100], y: [0, 100] }} locate={port} onWindow={onWindow} {...(window === undefined ? {} : { window })} /></div>
    );
    const { container, rerender } = render(chart());
    container.querySelector('svg')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 520, height: 340 }) as DOMRect;
    const view = (window?: { x: [number, number] }): ViewOnScreen => ({ locate: port, element: '#dots', shows: { x: 'x', y: 'y' }, zooms: { x: { kind: 'numbers' }, y: { kind: 'numbers' } }, ...(window === undefined ? {} : { window }) });

    const zoom = placementOf(act({ x: [20, 60] }), () => view());
    if (!zoom.placed || zoom.placement.target.on !== 'chart') throw new Error('expected a place on the chart');
    expect(zoom.placement.gesture).toBe('drag');
    const plot = box(container.querySelector('.vzf-window-keys')!);
    const width = plot.right - plot.left;
    expect(zoom.placement.target.locate.locate(zoom.placement.target.question)).toEqual({
      found: true,
      kind: 'box',
      box: { left: plot.left + 0.2 * width, top: plot.top, width: expect.closeTo(0.4 * width, 6), height: plot.bottom - plot.top },
    });

    // the whole range shows no reset control, so a reset has no place; once the window is drawn it is the control
    expect(placementOf(act({ x: null }), () => view())).toMatchObject({ placed: false, reason: 'no-place-known' });
    expect(container.querySelector('[data-vzf="window-reset"]')).toBeNull();
    rerender(chart({ x: [20, 60] }));
    const reset = placementOf(act({ x: null }), () => view({ x: [20, 60] }));
    if (!reset.placed || reset.placement.target.on !== 'element') throw new Error('expected a press on an element');
    expect(reset.placement.gesture).toBe('press');
    const control = container.querySelector(reset.placement.target.selector)!;
    expect(control.getAttribute('aria-label')).toBe('Reset the window: show the whole range');
    fireEvent.click(control);
    expect(onWindow).toHaveBeenCalledWith({});
  });
});

describe('the pointer offers a drag exactly where the chart draws the window', () => {
  const act = (window: unknown): RecordedAct => ({ verb: 'navigate', viewId: 'v', window, cause: {} }) as unknown as RecordedAct;
  const DOTS: ScatterDatum[] = [{ id: 'a', x: 1, y: 10 }, { id: 'b', x: 50, y: 40 }, { id: 'c', x: 900, y: 80 }];
  const DAYS = [{ date: '2026-04-01', value: 10 }, { date: '2026-04-10', value: 40 }, { date: '2026-04-30', value: 15 }];
  /**
   * Bounds as an act may carry them: numbers of either sign, zero, dates (one a date-time with no zone, read
   * as UTC), texts that are no date (`'12'`, which a lenient reader takes for a year, and `Apr 20 2026`, which
   * one takes for a day in the machine's zone); in either order, or the same twice.
   */
  const BOUNDS: readonly (number | string)[] = [-20, -1, 0, 0.5, 3, 40, 700, '2026-04-03', '2026-04-12', '2026-04-20T12:00', '2026-04-28', 'soon', '12', 'Apr 20 2026'];
  /** The three charts, each with the axis its `ViewOnScreen` names. */
  const CHARTS = [
    { name: 'a scatter', zooms: { x: { kind: 'numbers' }, y: { kind: 'numbers' } }, draw: (window: object) => <VizScatter data={DOTS} xField="x" yField="y" window={window} /> },
    { name: 'a scatter on a logarithmic x', zooms: { x: { kind: 'numbers', transform: 'log' }, y: { kind: 'numbers' } }, draw: (window: object) => <VizScatter data={DOTS} xField="x" yField="y" domain={{ transform: { x: 'log' } }} window={window} /> },
    { name: 'a line over dates', zooms: { x: { kind: 'dates' } }, draw: (window: object) => <VizLine data={DAYS} width={520} height={340} window={window} /> },
  ] as const;

  it('300 generated windows on x: the chart is the oracle (it says a window it could not draw), and the pointer answers no place exactly then', () => {
    const tally = { drawn: 0, refused: 0 };
    for (let seed = 1; seed <= 300; seed++) {
      const r = rng(seed);
      const chart = CHARTS[seed % CHARTS.length]!;
      const bounds = [BOUNDS[Math.floor(r() * BOUNDS.length)]!, BOUNDS[Math.floor(r() * BOUNDS.length)]!];
      const { container } = render(chart.draw({ x: bounds }));
      const said = container.querySelector('.vzf-window-words')!.textContent!;
      const drawn = !said.includes('a window on x could not be drawn');
      // (a window the chart draws is said as shown, so the two sentences never stand together)
      expect(said.startsWith('showing x '), `seed ${seed} ${chart.name} ${JSON.stringify(bounds)}: ${said}`).toBe(drawn);
      const answer = placementOf(act({ x: bounds }), () => ({ locate: locatePort(), element: '#v', shows: { x: 'x', y: 'y' }, zooms: chart.zooms }));
      expect(answer.placed, `seed ${seed} ${chart.name} ${JSON.stringify(bounds)}: ${answer.placed ? 'a drag' : answer.words}`).toBe(drawn);
      if (!answer.placed) expect(answer.reason).toBe('no-place-known');
      tally[drawn ? 'drawn' : 'refused']++;
      cleanup();
    }
    // both answers were met, many times each (`'12'` and `Apr 20 2026` are no dates, so fewer pairs draw than numbers alone would)
    expect(tally.drawn).toBeGreaterThan(20);
    expect(tally.refused).toBeGreaterThan(100);
  });
});

describe('VizLine draws a window on its x', () => {
  const DATA = [
    { date: '2026-04-01', value: 10 },
    { date: '2026-04-10', value: 40 },
    { date: '2026-04-20', value: 50 },
    { date: '2026-04-30', value: 15 },
  ];

  it('on a run of dates: every dot drawn, clipped to the plot, ticked only inside, said in days', () => {
    const { container } = render(<VizLine data={DATA} width={520} height={340} window={{ x: ['2026-04-05', '2026-04-25'] }} onWindow={() => {}} />);
    expect(container.querySelectorAll('circle.vzf-line-dot')).toHaveLength(4);
    const clip = container.querySelector('svg.vzf-window-clip')!;
    expect(clip.querySelectorAll('circle.vzf-line-dot')).toHaveLength(4);
    const ticks = [...container.querySelectorAll('text.vzf-tick')].map((t) => t.textContent).filter((t) => t!.startsWith('2026-'));
    expect(ticks).toEqual(['2026-04-10', '2026-04-20']);
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe('showing x 2026-04-05 – 2026-04-25; nothing is filtered');
  });

  it('on a run of numbers: the numbers as they are', () => {
    const run = [{ at: 1, value: 3 }, { at: 5, value: 4 }, { at: 9, value: 2 }];
    const { container } = render(<VizLine data={run} width={520} height={340} window={{ x: [2, 8] }} />);
    expect(container.querySelectorAll('svg.vzf-window-clip circle.vzf-line-dot')).toHaveLength(3);
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe('showing x 2 – 8; nothing is filtered');
  });

  it.each([
    ['fully outside the data', { x: ['2030-01-01', '2030-02-01'] as [string, string] }, 'showing x 2030-01-01 – 2030-02-01; nothing is filtered; no mark falls inside this window'],
    ['wider than the data', { x: ['2020-01-01', '2030-01-01'] as [string, string] }, 'showing x 2020-01-01 – 2030-01-01; nothing is filtered'],
    ['inside one day: the time is kept', { x: ['2026-04-10T06:00', '2026-04-10T18:00'] as [string, string] }, 'showing x 2026-04-10T06:00 – 2026-04-10T18:00; nothing is filtered; no mark falls inside this window'],
  ])('a window %s is said as it was given', (_name, window, words) => {
    const { container } = render(<VizLine data={DATA} width={520} height={340} window={window} />);
    expect(container.querySelectorAll('circle.vzf-line-dot')).toHaveLength(4);
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe(words);
  });

  it('with its date and value fields declared: marks inside are shown, and a window with none inside says so', () => {
    // the chart's points are always `{ date, value }` (`LinePoint`): the declared fields name the columns they came
    // from, so the declared set-up is the renderer's — rows keyed by those columns, the encodings naming them
    const rows: RenderRow[] = [
      { id: 'a', day: '2026-04-01', visits: 10 },
      { id: 'b', day: '2026-04-10', visits: 40 },
      { id: 'c', day: '2026-04-20', visits: 50 },
      { id: 'd', day: '2026-04-30', visits: 15 },
    ];
    const drawn = (window: { readonly x: readonly [string, string] }): HTMLElement => {
      const root = document.createElement('div');
      document.body.appendChild(root);
      const callbacks: RendererCallbacks = { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
      const mounted = lineRenderer().mount(root, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'visits', callbacks });
      mounted.update({ rows, encodings: { x: 'day', y: 'visits' }, selection: emptySelection('visits'), hover: null, theme: {}, size: { width: 520, height: 340 }, window: { x: [...window.x] } });
      return root;
    };
    const inside = drawn({ x: ['2026-04-05', '2026-04-25'] });
    expect(inside.querySelectorAll('svg.vzf-window-clip circle.vzf-line-dot')).toHaveLength(4);
    expect(inside.querySelector('.vzf-window-words')!.textContent).toBe('showing x 2026-04-05 – 2026-04-25; nothing is filtered');
    const none = drawn({ x: ['2026-05-01', '2026-05-09'] });
    expect(none.querySelectorAll('svg.vzf-window-clip circle.vzf-line-dot')).toHaveLength(4);
    expect(none.querySelector('.vzf-window-words')!.textContent).toBe('showing x 2026-05-01 – 2026-05-09; nothing is filtered; no mark falls inside this window');
  });

  it('a window on y is said and not drawn: the value axis keeps its span', () => {
    const { container } = render(<VizLine data={DATA} window={{ y: [0, 20] }} />);
    expect(container.querySelector('svg.vzf-window-clip')).toBeNull();
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe('a window on y could not be drawn, so the whole range is shown');
  });

  it('a band has no window: one recorded on its x is said, not drawn', () => {
    const band = [{ date: 'North', value: 1 }, { date: 'South', value: 2 }];
    const { container } = render(<VizLine data={band} window={{ x: [1, 2] }} />);
    expect(container.querySelector('svg.vzf-window-clip')).toBeNull();
    expect(container.querySelector('.vzf-window-words')!.textContent).toBe('a window on x could not be drawn, so the whole range is shown');
  });
});

describe('the renderers hand RenderState.window to the chart, and the reset to navigate', () => {
  const ROWS: RenderRow[] = [
    { id: 'a', price: 10, weight: 1, date: '2026-04-01' },
    { id: 'b', price: 50, weight: 2, date: '2026-04-10' },
    { id: 'c', price: 90, weight: 3, date: '2026-04-20' },
  ];

  it.each([
    ['scatter', scatterRenderer(), { x: 'price', y: 'weight' }, { x: [20, 80] as [number, number] }, true],
    ['line', lineRenderer(), { x: 'date', y: 'weight' }, { x: ['2026-04-05', '2026-04-15'] as [string, string] }, { x: true }],
  ])('%s', (_name, renderer, encodings, window, panZoom) => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const navigate = vi.fn();
    const callbacks: RendererCallbacks = { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate };
    const mounted = renderer.mount(root, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks });
    expect(mounted.hello.capabilities.canPanZoom).toEqual(panZoom);
    const windowNote = 'the y window was set on "price"; y shows "weight" now, so it is not applied';
    mounted.update({ rows: ROWS, encodings, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 520, height: 340 }, window, windowNote });
    expect(root.querySelector('svg.vzf-window-clip')).not.toBeNull();
    expect(root.querySelector('.vzf-window-words')!.textContent).toContain(`; ${windowNote}`);
    fireEvent.click(root.querySelector('[aria-label="Reset the window: show the whole range"]')!);
    expect(navigate).toHaveBeenCalledWith({});
    mounted.unmount();
  });
});
