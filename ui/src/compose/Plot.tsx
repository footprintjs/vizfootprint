import { useMarkGrant } from '../chartContext/useMarkGrant.js';
import { useCustomChart, useExpectedCharts } from '../chartContext/index.js';
import { numberText, withUnit } from '../primitives/amount.js';
import { bandCentre, bandWidth, clipToWidth, linearScale, type LinearScale } from '../primitives/scales.js';
import { EmptyLayer, NumberLabel, RowLabel } from './labels.js';
import { ObservationMark } from './Observation.js';
import { plan, type PlotProps, type RuleProps, type Series } from './parts.js';

interface Draw {
  series: Series;
  multiple: boolean;
  plot: PlotProps;
  rule?: RuleProps;
  x: LinearScale;
  top: number;
  step: number;
}

function DrawLayer({ series, plot, x, top, step, rule, multiple }: Draw) {
  const { id, target, layer, marks, omitted } = series;
  const title = layer.title ?? plot.title;
  const glyph = typeof target === 'string' ? target : target.name;
  const selected = marks.find(m => m.key === layer.selectedKey);
  const refs = useCustomChart({
    viewId: id, kind: 'custom', title, marks: marks.length, omitted,
    channels: {
      x: { field: layer.value, unit: layer.unit, domain: x.domain, scale: 'linear' },
      y: { field: layer.category, scale: 'band' },
    },
    actions: layer.onSelect && marks.length ? ['select'] : [],
    details: { glyph, stem: series.stem, guide: rule?.label, target: rule?.value, selected: selected?.label },
  }, useMarkGrant(plot.screen, id));
  const seriesLabel = multiple ? layer.title ?? layer.value : undefined;
  return <g ref={refs?.root} role="group" aria-label={title}>
    {!marks.length && <EmptyLayer title={seriesLabel ?? title} omitted={omitted} width={plot.width}
      y={bandCentre(top, step, 0)}/>}
    {marks.map((datum, index) => {
      const y = bandCentre(top, step, index);
      return <g key={JSON.stringify(datum.key)}>
        <RowLabel category={datum.label} series={seriesLabel} width={x.range[0] - 18} y={y}/>
        <ObservationMark series={series} datum={datum} refs={refs} x={x} y={y}/>
        <NumberLabel x={plot.width-4} y={y+4} fontSize={12} textAnchor="end">{numberText(datum.value)}</NumberLabel>
      </g>;
    })}
  </g>;
}

function plotTitle(text: string, width: number) {
  return clipToWidth(text, width, 7).text;
}

function rowCount(series: Series) {
  return Math.max(1, series.marks.length);
}

/** A common quantitative x axis with separate bands for each series. */
export function Plot(props: PlotProps) {
  const { layers, rule, domain } = plan(props);
  const { title, width, height } = props;
  useExpectedCharts(layers.map(l => l.id));
  const count = layers.reduce((n, layer) => n + rowCount(layer), 0);
  const omitted = layers.reduce((n, layer) => n + layer.omitted, 0);
  const step = bandWidth(28, height - 26, count);
  if (!Number.isFinite(width + height) || width < 180 || step < 24)
    return <span role="status">Not enough room for the chart.</span>;
  const x = linearScale(domain[0], domain[1], Math.min(120, width * .34), width - 64);
  // the ends of the axis and a rule are places on it, so they keep its format (a year reads 2019); a mark's value is an amount
  const guide = rule ? rule.label + ' ' + rule.value : undefined;
  const unit = layers[0]!.layer.unit;
  const caption = [omitted ? numberText(omitted) + ' omitted' : '', withUnit(domain.join(' – '), unit), guide].filter(Boolean).join(' · ');
  let top = 28;
  const name = title + ' · ' + caption;
  return <svg width={width} height={height} role="group" aria-label={name}>
    <title>{name}</title>
    <text x={4} y={16} fontSize={12} fill="currentColor">{plotTitle(caption, width-8)}</text>
    {layers.map(series => {
      const start = top;
      top += step * rowCount(series);
      return <DrawLayer key={series.id} multiple={layers.length > 1} series={series} plot={props} rule={rule} x={x} top={start} step={step}/>;
    })}
    {rule && <line aria-hidden="true" pointerEvents="none" x1={x(rule.value)} x2={x(rule.value)}
      y1={26} y2={height - 24} stroke="currentColor" strokeWidth={2} strokeDasharray="3 2" />}
    {domain.map((d, i) => <NumberLabel key={i} textAnchor="middle" x={x(d)} y={height-7} fontSize={11}>{String(d)}</NumberLabel>)}
  </svg>;
}
