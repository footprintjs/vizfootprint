/** Only the public Highcharts objects we use. The host supplies its own copy of Highcharts. */
import { MAX_SCREEN_ROWS } from '../../contract/locate.js';
import type { MarkFrame, MarkScreen, ScreenMark } from '../../contract/locate.js';

interface Axis {
  getExtremes(): { readonly min: number; readonly max: number };
}

export interface HighchartsBars {
  readonly container: Element;
  readonly series: readonly {
    readonly type: string;
    readonly xAxis: Axis;
    readonly yAxis: Axis;
    readonly visible: boolean;
    readonly points: readonly {
      readonly x: number;
      readonly category: string | number;
      readonly y?: number | null;
      readonly visible: boolean;
      readonly selected: boolean;
      readonly graphic?: { readonly element: Element };
    }[];
  }[];
}

// Highcharts.addEvent returns an unbinder typed as Function in Highcharts 12.
type AddEvent = (chart: HighchartsBars, event: 'render' | 'destroy', listener: () => void) => Function;

function picture({ container: element, series }: HighchartsBars): MarkFrame | undefined {
  const bars = series[0];
  const unsupported = { element, marks: 'unsupported', omitted: 0 } as const;
  if (!bars || series.length > 1 || (bars.type !== 'column' && bars.type !== 'bar')) return unsupported;
  if (!bars.visible) return;
  if (bars.points.length > MAX_SCREEN_ROWS) return { element, marks: 'context_too_large', omitted: 0 };
  const categories = bars.xAxis.getExtremes();
  const measures = bars.yAxis.getExtremes();
  const marks: ScreenMark[] = [];
  for (const point of bars.points) {
    const { x, category, y, selected, visible, graphic } = point;
    if (!visible || y == null) continue;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return unsupported;
    // Highcharts can keep a zoomed-out point in series.points. Its clipped
    // SVG path still has a positive bounding box and can pass checkVisibility.
    if (x < categories.min || x > categories.max || y < measures.min || y > measures.max) continue;
    // Never use the tooltip key, user options, an axis conversion or a nearest point.
    if (!graphic || typeof category !== 'string') return unsupported;
    marks.push({ key: String(x), element: graphic.element, label: category, measure: y, outline: selected ? 'selected' : 'none' });
  }
  return { element, marks, omitted: bars.points.length - marks.length };
}

/**
 * Attach a mounted, single-series, categorical SVG bar or column chart.
 * Pass Highcharts.addEvent as the third argument. Teardown is automatic on
 * chart.destroy(), or call the returned function to stop sharing earlier.
 */
export function attachHighcharts(screen: MarkScreen, chart: HighchartsBars, addEvent: AddEvent): () => void {
  let committed = picture(chart);
  const detach = screen.attach(() => {
    if (!committed || typeof committed.marks === 'string') return committed;
    // Point.update(options, false) can change y before the next redraw. Reject
    // that interval. Point.select updates its own outline without a chart render.
    const live = picture(chart);
    if (!live || live.element !== committed.element || live.omitted !== committed.omitted) return;
    const current = live.marks;
    if (typeof current === 'string' || current.length !== committed.marks.length) return;
    if (committed.marks.every((old, i) => {
      const mark = current[i]!;
      return mark.key === old.key && mark.label === old.label && mark.measure === old.measure && mark.element === old.element;
    })) return live;
  });
  const offRender = addEvent(chart, 'render', () => {
    committed = picture(chart);
    screen.changed?.();
  });
  const offDestroy = addEvent(chart, 'destroy', stop);
  let active = true;
  function stop() {
    if (!active) return;
    active = false;
    committed = undefined;
    offRender();
    offDestroy();
    detach();
  }
  return stop;
}
