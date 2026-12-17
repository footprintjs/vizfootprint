import { memo, useRef, useState, type JSX, type PointerEvent } from 'react';
import type { LiveStatus } from 'vizfootprint/live';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';
import { svgPoint, validPoint } from '../primitives/svgPoint.js';
import { startsDrag, takeDrag } from '../primitives/takeDrag.js';
import { ink, watchInk } from './ink.js';
import { canvasPainter, forRuns, webglPainter } from './paint.js';
import type { DenseMark, DensePlot } from './plot.js';

// Shared layout for the two equal-size drawing surfaces even without host CSS.
const surfaceStyle = { display: 'block', width: '100%', height: '100%' };
const overlayStyle = { ...surfaceStyle, position: 'absolute', inset: 0 } as const;
const frameStyle = { maxWidth: '100%', position: 'relative' } as const;

type Surface = 'svg' | 'canvas' | 'webgl';
export type DenseRenderer = Surface | 'auto';
export interface VizDenseProps {
  readonly plot: DensePlot;
  readonly label: string;
  readonly viewId?: string;
  readonly renderer?: DenseRenderer;
  /** Pass the status paired with this picture to disclose missing updates. */
  readonly live?: LiveStatus;
  /** Keep only selections valid for this snapshot. IDs absent from the picture draw no ring. */
  readonly selected?: readonly string[];
  readonly onPick?: (ids: readonly string[], version: number) => void;
}

function SVGMarks({ plot }: { plot: DensePlot }) {
  const nodes: JSX.Element[] = [];
  forRuns(plot, (start, length, dots) => {
    if (dots) {
      for (let i = start; i < start + length; i++) {
        const { x, y } = plot.points[i]!;
        nodes.push(<circle key={i} cx={x} cy={y} r={2} fill={ink} />);
      }
    } else {
      const path = plot.points.slice(start, start + length).map(p => p.x + ',' + p.y).join(' ');
      nodes.push(<polyline key={start} points={path} stroke={ink} fill="none" />);
    }
  });
  return <svg style={surfaceStyle} viewBox={bounds(plot)} aria-hidden="true">{nodes}</svg>;
}
function bounds(plot: DensePlot) {
  return '0 0 ' + plot.width + ' ' + plot.height;
}

// This component never receives selection state. In particular, a redraw of a
// linked ring must not rebuild a six-figure SVG tree or upload another buffer.
const Marks = memo(function Marks({ plot, surface, fail }: {
  plot: DensePlot; surface: Surface; fail: (surface: Surface) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useIsomorphicLayoutEffect(() => {
    if (surface === 'svg') return;
    const node = ref.current!;
    const lost = () => fail(surface);
    const event = surface === 'webgl' ? 'webglcontextlost' : 'contextlost';
    node.addEventListener(event, lost);
    const painter = surface === 'webgl' ? webglPainter(node, plot) : canvasPainter(node, plot);
    if (!painter) {
      node.removeEventListener(event, lost);
      return lost();
    }
    const stop = watchInk(node, painter, lost);
    return () => {
      stop();
      node.removeEventListener(event, lost);
    };
  }, [plot, surface, fail]);
  if (surface === 'svg') return <SVGMarks plot={plot} />;
  return <canvas ref={ref} key={surface} width={plot.width} height={plot.height} aria-hidden="true"
    style={{ ...surfaceStyle, color: ink }} />;
});

interface Drag { pointer: number; x: number; y: number; plot: DensePlot }
type Press = PointerEvent<SVGSVGElement>;

export function VizDense({ plot, label, viewId = label, selected = [], renderer = 'auto', live, onPick }: VizDenseProps): JSX.Element {
  const { width, height, summary, points } = plot;
  if (!['svg', 'canvas', 'webgl', 'auto'].includes(renderer)) throw new TypeError('Unknown dense renderer');
  const [failed, fail] = useState<Surface>();
  let surface = renderer === 'auto' ? (points.length > 2000 ? 'canvas' : 'svg') : renderer;
  if (surface === 'webgl' && failed) surface = 'canvas';
  if (surface === 'canvas' && failed === 'canvas') surface = 'svg';
  const [drag, setDrag] = useState<Drag>();
  const [cursor, setCursor] = useState<Drag>();
  const [focus, setFocus] = useState<number | null>(null);
  useIsomorphicLayoutEffect(() => {
    setDrag(undefined);
    setCursor(undefined);
    setFocus(null);
  }, [plot, !!onPick]);
  const visible: DenseMark[] = [];
  for (const id of new Set(selected)) {
    const p = plot.mark(id);
    if (p) visible.push(p);
  }
  const enabled = onPick && points.length > 0;
  // The old cursor may be past the end during the first render of a shorter snapshot.
  const position = focus !== null && focus < points.length ? focus : 0;
  const current = points[position];
  const status = live?.version === summary.version ? live : undefined;
  const waiting = status?.missing ? ', waiting for version ' + status.missing + ', ' + status.pending + ' buffered' : '';
  const grain = summary.sampling === 'none' ? 'unsampled' : summary.sampling + ' sampling';
  const message = label + ', version ' + summary.version + ', ' + points.length + ' of ' + summary.input +
    ' points, ' + summary.gaps + ' missing, ' + grain + ', ' + visible.length + ' highlighted' + waiting;
  useChartDescription(() => ({
    viewId, title: label, kind: plot.kind,
    channels: { x: { scale: 'linear', field: 'x', domain: plot.xDomain }, y: { scale: 'linear', field: 'y', domain: plot.yDomain } },
    marks: summary.drawn, omitted: summary.input - summary.drawn,
    outline: { values: visible.map(p => p.id), exclude: false },
    details: { ...summary, renderer: surface, highlighted: visible.length,
      pending: status?.pending, missing: status?.missing ?? undefined },
    actions: enabled ? ['pick', 'box'] : [],
  }));

  function end() {
    setDrag(undefined);
    setCursor(undefined);
  }
  function begin(ev: Press) {
    if (!enabled || drag || !startsDrag(ev)) return;
    const p = svgPoint(ev);
    if (!validPoint(p)) return;
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
    takeDrag(ev);
    setDrag({ ...p, pointer: ev.pointerId, plot });
  }
  function cancel(ev: Press) {
    if (drag?.pointer === ev.pointerId) end();
  }
  function move(ev: Press) {
    if (!drag || drag.pointer !== ev.pointerId || drag.plot !== plot) return;
    const p = svgPoint(ev);
    if (!validPoint(p)) return end();
    if (ev.type === 'pointermove') {
      setCursor({ ...p, pointer: ev.pointerId, plot });
      return;
    }
    end();
    const ids = Math.hypot(p.x - drag.x, p.y - drag.y) < 4
      ? plot.nearest(drag, 8)
      : plot.box({ left: drag.x, top: drag.y, right: p.x, bottom: p.y });
    onPick!(ids, summary.version);
  }
  return (
    <div data-renderer={surface} data-version={summary.version}
      style={{ ...frameStyle, width, aspectRatio: width + ' / ' + height }}>
      <Marks surface={surface} plot={plot} fail={fail} />
      <svg width="100%" height="100%" viewBox={bounds(plot)}
        style={{ ...overlayStyle, touchAction: enabled ? 'none' : 'auto' }}
        aria-label={message} role={enabled ? 'slider' : 'img'} tabIndex={enabled ? 0 : undefined}
        aria-valuemin={enabled ? 1 : undefined} aria-valuemax={enabled ? points.length : undefined}
        aria-valuenow={enabled ? position + 1 : undefined}
        aria-valuetext={enabled ? current!.id + ', press Enter to pick' : undefined}
        onFocus={() => setFocus(0)} onBlur={() => setFocus(null)}
        onKeyDown={ev => {
          if (!enabled) return;
          switch (ev.key) {
            case 'Home': setFocus(0); break;
            case 'End': setFocus(points.length - 1); break;
            case 'ArrowLeft': case 'ArrowDown': setFocus(Math.max(0, position - 1)); break;
            case 'ArrowRight': case 'ArrowUp': setFocus(Math.min(points.length - 1, position + 1)); break;
            case 'Enter': case ' ': onPick!([current!.id], summary.version); break;
            default: return;
          }
          ev.preventDefault();
        }}
        onPointerDown={begin} onPointerMove={move} onPointerUp={move}
        onPointerCancel={cancel} onLostPointerCapture={cancel}>
        {visible.map(p => <circle key={p.id} data-highlight={p.id} cx={p.x} cy={p.y} r={5}
          fill="none" stroke="var(--vzf-clay, currentColor)" strokeWidth={2} />)}
        {focus !== null && current && <circle cx={current.x} cy={current.y} r={4} stroke="currentColor" fill="none" />}
        {drag && cursor && <rect x={Math.min(cursor.x, drag.x)} y={Math.min(cursor.y, drag.y)}
          width={Math.abs(cursor.x - drag.x)} height={Math.abs(cursor.y - drag.y)} fill={ink} fillOpacity={0.12} stroke={ink} />}
      </svg>
    </div>
  );
}
