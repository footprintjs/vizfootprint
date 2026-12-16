import { copyBar, MAX_SCREEN_ROWS, text, type Datum, type ScreenMark } from '../contract/locate.js';
import { counted, visibleFrame } from './svgFrame.js';
import type { BoundDescription, ChartContextAdapter } from './types.js';

type Series = { seriesIndex: 0 };

/** The public ECharts methods used by this adapter. The application owns ECharts. */
export interface EChartsScatter {
  getDom(): HTMLElement;
  isDisposed(): boolean;
  getVisual(series: Series, name: 'symbol' | 'symbolSize'): unknown;
  convertToPixel(series: Series, value: [string | number, number]): number[];
  containPixel(series: Series, pixel: number[]): boolean;
  on(event: 'rendered' | 'finished', listener: () => void): unknown;
  off(event: 'rendered' | 'finished', listener: () => void): unknown;
}

export interface EChartsPicture {
  readonly description: BoundDescription & { readonly kind: 'scatter' };
  /** The authorized, drawn points of this render. x and measure are the plotted pair.
   * The measure is read out with its plain digits unless the point says plain: false. */
  readonly points: readonly (Datum & { readonly x: string | number })[];
}

const series: Series = { seriesIndex: 0 };
// SVG transforms and browser boxes round differently. Refuse even a subpixel
// mismatch beyond this rounding allowance, and never pick the nearest point.
const equal = (a: number, b: number) => Math.abs(a - b) < 0.01;

function picture(chart: EChartsScatter, snapshot: () => EChartsPicture) {
  try {
    const { description, points } = snapshot();
    const { omitted = 0 } = description;
    if (description.kind !== 'scatter' || points.length > MAX_SCREEN_ROWS || !Number.isSafeInteger(omitted) || omitted < 0) return;
    const roots = chart.getDom().querySelectorAll('svg');
    const svg = roots[0];
    if (!svg || roots.length !== 1) return;
    const matrix = svg.getScreenCTM();
    if (!matrix || matrix.b || matrix.c || matrix.a <= 0 || matrix.d <= 0) return;
    const size = chart.getVisual(series, 'symbolSize');
    if (typeof size !== 'number' || !(size > 0) || chart.getVisual(series, 'symbol') !== 'circle') return;
    const graphics = svg.querySelectorAll('path,circle');
    // Leave room for axes and grid lines but bound the number of layout reads.
    if (graphics.length > MAX_SCREEN_ROWS * 4) return;
    const dots = [];
    for (const element of graphics) {
      const box = element.getBoundingClientRect();
      if (!equal(box.width / matrix.a, size) || !equal(box.height / matrix.d, size)) continue;
      const x = (box.left + box.width / 2 - matrix.e) / matrix.a;
      const y = (box.top + box.height / 2 - matrix.f) / matrix.d;
      dots.push({ element, x, y });
    }
    if (dots.length !== points.length) return;
    const marks: ScreenMark[] = [];
    for (const { x, measure, key, label, outline = 'none', plain = true, mean } of points) {
      if (!(text(x) || Number.isFinite(x)) || !Number.isFinite(measure)) return;
      const pixel = chart.convertToPixel(series, [x, measure]);
      if (pixel.length !== 2 || !pixel.every(Number.isFinite) || !chart.containPixel(series, pixel)) return;
      const matches = dots.filter(dot => equal(dot.x, pixel[0]!) && equal(dot.y, pixel[1]!));
      if (matches.length !== 1) return;
      const { element } = matches[0]!;
      marks.push({ ...copyBar({ label, measure, outline, plain, mean }), key, element });
    }
    const frame = visibleFrame({ element: svg, marks, omitted });
    if (frame) return { description: counted(description, marks.length, omitted), frame };
  } catch {
    // A failed projection or host read cannot supply a partial chart.
    return;
  }
}

/**
 * Bind after the first settled setOption. Use one Cartesian SVG scatter series
 * with uniform visible circles, no marker offsets, and no extra dot graphics.
 * Supply a pure projection of the current visible points. Call the binding's
 * invalidate() before a lazy update, and dispose the binding before chart.dispose().
 */
export function echartsAdapter(chart: EChartsScatter, snapshot: () => EChartsPicture): ChartContextAdapter {
  return sink => {
    if (chart.isDisposed()) {
      sink.dispose();
      return () => {};
    }
    let active = true;
    let version = 0;
    const rendered = () => {
      if (!active) return;
      version++;
      sink.invalidate();
    };
    const finished = () => {
      if (!active || chart.isDisposed()) return;
      const id = ++version;
      const current = () => active && version === id && !chart.isDisposed();
      const committed = picture(chart, snapshot);
      if (!current()) return;
      if (!committed) return sink.invalidate();
      const { description, frame } = committed;
      sink.commit(description, () => {
        if (!current()) return;
        const live = picture(chart, snapshot)?.frame;
        if (!live || !current() || live.element !== frame.element || live.omitted !== frame.omitted ||
            live.marks.length !== frame.marks.length) return;
        if (frame.marks.every((mark, i) => {
          const next = live.marks[i]!;
          return mark.key === next.key && mark.element === next.element && mark.label === next.label &&
            mark.measure === next.measure && mark.outline === next.outline;
        })) return live;
      });
    };
    // ECharts has no public dispose event. Watch its root being emptied, then
    // confirm disposal with the instance before retiring this mount.
    const observer = new MutationObserver(() => {
      if (chart.isDisposed()) stop();
    });
    function stop() {
      if (!active) return;
      active = false;
      observer.disconnect();
      if (!chart.isDisposed()) {
        chart.off('rendered', rendered);
        chart.off('finished', finished);
      }
      sink.dispose();
    }
    try {
      observer.observe(chart.getDom(), { childList: true });
      chart.on('rendered', rendered);
      chart.on('finished', finished);
      finished();
      return stop;
    } catch (error) {
      stop();
      throw error;
    }
  };
}
