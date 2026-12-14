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

function picture({ container: element, series }: HighchartsBars, points: boolean): MarkFrame | undefined {
  const plot = series[0];
  const unsupported = { element, marks: 'unsupported', omitted: 0 } as const;
  const types = points ? ['line', 'scatter'] : ['column', 'bar'];
  if (!plot || series.length > 1 || !types.includes(plot.type)) return unsupported;
  if (!plot.visible) return;
  if (plot.points.length > MAX_SCREEN_ROWS) return { element, marks: 'context_too_large', omitted: 0 };
  const categories = plot.xAxis.getExtremes();
  const measures = plot.yAxis.getExtremes();
  const marks: ScreenMark[] = [];
  for (const point of plot.points) {
    const { x, category, y, selected, visible, graphic } = point;
    if (!visible || y == null) continue;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return unsupported;
    // Highcharts can keep a zoomed-out point in series.points. Its clipped
    // SVG path still has a positive bounding box and can pass checkVisibility.
    if (x < categories.min || x > categories.max || y < measures.min || y > measures.max) continue;
    // Never use the tooltip key, user options, an axis conversion or a nearest point.
    if (!graphic || (typeof category !== 'string' && !(points && category === x))) return unsupported;
    const target = graphic.element;
    if (points && (target.namespaceURI !== 'http://www.w3.org/2000/svg' || !['path', 'circle'].includes(target.localName)))
      return unsupported;
    const key = points ? `${plot.type}:${x}` : String(x);
    marks.push({ key, element: target, label: String(category), measure: y, outline: selected ? 'selected' : 'none' });
  }
  return { element, marks, omitted: plot.points.length - marks.length };
}

/**
 * Attach one settled SVG bar or column series with string categories.
 * Pass { marks: 'points' } for line or scatter with individual SVG markers.
 * Each point shares its string category or numeric x as label and y as measure.
 * Pass Highcharts.addEvent as the third argument. Teardown is automatic on
 * chart.destroy(), or call the returned function to stop sharing earlier.
 */
export function attachHighcharts(
  screen: MarkScreen, chart: HighchartsBars, addEvent: AddEvent,
  options?: { readonly marks: 'bars' | 'points' },
): () => void {
  const points = options?.marks === 'points';
  let committed = picture(chart, points);
  const detach = screen.attach(() => {
    if (!committed || typeof committed.marks === 'string') return committed;
    // Point.update(options, false) can change y before the next redraw. Reject
    // that interval. Point.select updates its own outline without a chart render.
    const live = picture(chart, points);
    if (!live || live.element !== committed.element || live.omitted !== committed.omitted) return;
    const current = live.marks;
    if (typeof current === 'string' || current.length !== committed.marks.length) return;
    if (committed.marks.every((old, i) => {
      const mark = current[i]!;
      return mark.key === old.key && mark.label === old.label && mark.measure === old.measure && mark.element === old.element;
    })) return live;
  });
  const offRender = addEvent(chart, 'render', () => {
    committed = picture(chart, points);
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
