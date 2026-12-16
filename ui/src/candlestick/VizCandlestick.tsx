import type { ReactNode } from 'react';
import { useCustomChart } from '../chartContext/useCustomChart.js';
import type { MarkScreen } from '../contract/locate.js';
import { selectionForView } from '../contract/selection.js';
import { numberText } from '../primitives/amount.js';
import { Axis } from '../primitives/Axis.js';
import { clipToWidth, linearScale, roundTicksThatFit, squeezedLength } from '../primitives/scales.js';
import { CandleGlyph } from './CandleGlyph.js';
import { candles, type Candle, type Span } from './model.js';

export interface CandlePlot {
  readonly width: number;
  readonly height: number;
  readonly x: Span;
  readonly y: Span;
}

export interface VizCandlestickProps {
  readonly viewId: string;
  readonly title: string;
  readonly unit: string;
  readonly width: number;
  readonly height: number;
  readonly data: readonly Candle[];
  readonly domain?: Span;
  readonly screen?: MarkScreen;
  readonly selected?: string | null;
  readonly onSelect?: (period: string | null) => void;
  /** SVG in plot coordinates. Period centres are numbered from one, including gaps. */
  readonly guides?: (plot: CandlePlot) => ReactNode;
}

const left = 52, top = 27;
function layout({ width, height, data, domain }: VizCandlestickProps) {
  const w = width - left - 12, h = height - top - 25;
  if (!Number.isFinite(width + height) || w < Math.max(116, data.length * 32) || height < 130)
    return 'Not enough room for the candlestick chart.';
  const model = candles(data, domain);
  if (typeof model === 'string') return model;
  const { slots, y } = model;
  if (!Number.isFinite(h / (y[1] - y[0]))) return 'The price range is too small to draw.';
  const plot: CandlePlot = { width: w, height: h, x: [.5, slots.length + .5], y };
  return { ...model, plot, step: w / slots.length };
}

/** A period is selected as a unit. Each of its four visible endpoints is measured separately. */
export function VizCandlestick(props: VizCandlestickProps) {
  const { viewId, title, unit, width, height, screen, onSelect, guides } = props;
  const picture = layout(props);
  const selected = typeof picture === 'string' ? undefined
    : picture.slots.find(slot => slot.quote && slot.period === props.selected)?.period;
  const refs = useCustomChart(typeof picture === 'string'
    ? { viewId, title, kind: 'custom', channels: {}, unavailable: picture }
    : {
      viewId, title, kind: 'custom', marks: picture.count * 4, omitted: picture.omitted,
      channels: {
        x: { field: 'period', scale: 'band', domain: picture.slots.map(slot => slot.period) },
        y: { label: 'Open, high, low, close', unit, scale: 'linear', domain: picture.y },
      },
      actions: onSelect ? ['select'] : [],
      selection: selectionForView(selected ? [{ viewId, field: 'period', kind: 'point', value: selected }] : [], viewId),
      details: { glyph: 'candlestick', periods: picture.count, selected },
    }, screen);
  if (typeof picture === 'string') return <span role="status">{picture}</span>;

  const { plot, step, slots, omitted } = picture;
  const x = linearScale(...plot.x, 0, plot.width);
  const y = linearScale(...plot.y, plot.height, 0);
  const ticks = roundTicksThatFit(...plot.y, 4, y, 'height').map(t => ({ position: y(t.value), label: t.label }));
  const periods = slots.map(({ period }, i) => {
    const text = clipToWidth(period, step - 4, 7);
    return { position: x(i + 1), label: text.text, title: text.clipped ? period : undefined };
  });
  const caption = (omitted ? numberText(omitted) + ' omitted · ' : '') + unit;
  const room = guides ? 86 : width - 8;
  const header = clipToWidth(caption, room, 5).text;
  const name = title + ' · ' + caption;
  return <svg ref={refs?.root} width={width} height={height} className="vzf vzf-candlestick" role="group" aria-label={name}>
    <title>{name}</title>
    <text x={4} y={14} fontSize={11} fill="currentColor" lengthAdjust="spacingAndGlyphs"
      textLength={squeezedLength(header, room)}>{header}</text>
    <g className="vzf-candle-plot" transform={`translate(${left} ${top})`}>
      <g pointerEvents="none" stroke="var(--vzf-line-soft, currentColor)">
        {ticks.map(({ position }, i) => <line key={i} x2={plot.width} y1={position} y2={position}/>)}
      </g>
      <Axis at={0} orient="left" range={y.range} ticks={ticks} labelBounds={[-left, plot.width]}/>
      <Axis at={plot.height} orient="bottom" range={x.range} ticks={periods}/>
      {slots.map(({ quote }, i) => quote && <CandleGlyph key={quote.period} quote={quote} unit={unit}
        x={x(i + 1)} step={step} y={y} selected={selected === quote.period} onSelect={onSelect} refs={refs} />)}
      {guides?.(plot)}
    </g>
  </svg>;
}
