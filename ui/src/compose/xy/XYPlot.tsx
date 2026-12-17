import { useMemo, useState } from 'react';
import { useCustomChart, useExpectedCharts } from '../../chartContext/index.js';
import { useMarkGrant } from '../../chartContext/useMarkGrant.js';
import { Axis, placeTicks } from '../../primitives/Axis.js';
import { withUnit } from '../../primitives/amount.js';
import { keyActivates } from '../../primitives/pointSelect.js';
import { clipToWidth, linearScale, roundTicksThatFit } from '../../primitives/scales.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { edges } from './edges.js';
import { samples, type Sample } from './model.js';
import type { XYPlotProps } from './types.js';

function controls(activate?: () => void) {
  return activate ? { role: 'button', tabIndex: 0, onClick: activate, onKeyDown: keyActivates(activate) }
    : { role: 'img' };
}

function Estimate({ plot, point, cx, cy, refs }: {
  plot: XYPlotProps; point: Sample; cx: number; cy: number; refs: ReturnType<typeof useCustomChart>;
}) {
  const { key, x, y, low, high } = point;
  const { glyph, selectedKey, onSelect, onHit, ribbon, unit } = plot;
  const selected = selectedKey === key;
  const label = plot.x + ' ' + x + ' · ' + ribbon.label + ' ' + withUnit(low + ' to ' + high, unit);
  const words = label + ' · ' + plot.y + ' ' + withUnit(String(y), unit);
  const read = useMemo(() => refs?.mark({
    key: JSON.stringify(key), label, measure: y, plain: true, outline: selected ? 'selected' : 'none',
  }), [refs, key, label, y, selected]);
  const action = controls(onSelect || onHit ? () => {
    onHit?.({ kind: 'point', keys: [key] });
    onSelect?.(selected ? null : key);
  } : undefined);
  const attrs = { ...action, 'aria-label': words, 'aria-pressed': onSelect ? selected : undefined,
    'data-vzf-xy': 'point', fill: 'currentColor', stroke: selected ? 'var(--vzf-brand-deep, currentColor)' : 'none' };
  return glyph ? <g {...attrs} ref={read} transform={`translate(${cx} ${cy})`}>
    <title>{words}</title>{glyph({ x, y, low, high, selected })}
  </g> : <circle {...attrs} ref={read} cx={cx} cy={cy} r={selected ? 6 : 4} strokeWidth={2}><title>{words}</title></circle>;
}

// Fixed scales and even the extrema can stay still as an interior bound moves.
// Compare exact projected inputs locally. Only a revision and bounded facts
// leave this component, and only in a context that permits custom details.
function useShapeRevision(points: readonly Sample[]) {
  const signature = JSON.stringify(points.map(p => [p.x, p.y, p.low, p.high, p.join]));
  const [shape, setShape] = useState({ signature, revision: 0 });
  if (shape.signature !== signature) setShape({ signature, revision: shape.revision + 1 });
  return shape.revision;
}

function Picture({ plot, model }: { plot: XYPlotProps; model: ReturnType<typeof samples> }) {
  const { id, title, guide, unit, ribbon, width, height, onHit, edges: search } = plot;
  const { points, xDomain, yDomain, omitted, lowest, highest } = model;
  const x = linearScale(...xDomain, 54, width - 14);
  const y = linearScale(...yDomain, height - 44, 32);
  const bounds = [2, width - 2] as const;
  const pieces = edges(points, x, y, ribbon.label, unit);
  const revision = useShapeRevision(points);
  const refs = useCustomChart({
    viewId: id, kind: 'custom', title, marks: points.length, omitted,
    channels: {
      x: { field: plot.x, scale: 'linear', domain: xDomain },
      y: { field: plot.y, unit, scale: 'linear', domain: yDomain },
      low: { field: ribbon.low, unit }, high: { field: ribbon.high, unit },
    },
    actions: points.length ? [plot.onSelect && 'select', onHit && 'inspect'].filter((s): s is string => !!s) : [],
    details: { ribbon: ribbon.label, lowest, highest, revision,
      guide: guide?.label, target: guide?.value, selectedX: points.find(p => p.key === plot.selectedKey)?.x },
  }, useMarkGrant(plot.screen, id));
  useIsomorphicLayoutEffect(() => {
    if (!search) return;
    const index = search.createIndex(pieces.map(p => p.geometry));
    let active = true;
    search.bind(at => active ? index.hit(at).map(i => pieces[i]!.hit) : []);
    return () => { active = false; search.bind(null); };
  }, [search, pieces]);

  const caption = [!points.length && 'No observations', omitted && omitted + ' omitted',
    withUnit(plot.y, unit), ribbon.label, guide && guide.label + ' ' + withUnit(String(guide.value), unit)]
    .filter(Boolean).join(' · ');
  const description = title + ' · ' + plot.x + ' · ' + caption;
  return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={description}>
    <title>{description}</title>
    <text x={4} y={15} fontSize={12} fill="currentColor">{clipToWidth(caption, width-8, 7).text}</text>
    <text x={width/2} y={height-6} fontSize={12} textAnchor="middle" fill="currentColor">{clipToWidth(plot.x, width-8, 7).text}</text>
    <Axis orient="left" at={x.range[0]} range={y.range} labelBounds={bounds}
      ticks={placeTicks(roundTicksThatFit(...yDomain, 5, y, 'height'), y)} />
    <Axis orient="bottom" at={y.range[0]} range={x.range} labelBounds={bounds}
      ticks={placeTicks(roundTicksThatFit(...xDomain, 6, x, 'width', bounds), x)} />
    {guide && <line x1={x.range[0]} x2={x.range[1]} y1={y(guide.value)} y2={y(guide.value)}
      aria-hidden="true" stroke="currentColor" strokeDasharray="4 3" pointerEvents="none" />}
    <g ref={refs?.root} color="var(--vzf-brand, currentColor)">
      {pieces.map(({ hit, geometry, d, label }, i) => {
        const filled = geometry.kind === 'area';
        return <path key={i} data-vzf-xy={hit.kind} d={d} aria-label={label}
          {...controls(onHit && (() => onHit(hit)))} pointerEvents={filled ? 'fill' : 'stroke'}
          fill={filled ? 'currentColor' : 'none'} fillOpacity={0.2}
          stroke={filled ? 'none' : 'currentColor'} strokeWidth={2} strokeLinecap="round"><title>{label}</title></path>;
      })}
      {points.map(p => <Estimate key={JSON.stringify(p.key)} plot={plot} point={p} refs={refs} cx={x(p.x)} cy={y(p.y)} />)}
    </g>
  </svg>;
}

/** One ordered estimate series, with its uncertainty interval on the same axes. */
export function XYPlot(props: XYPlotProps) {
  useExpectedCharts([props.id]);
  const model = samples(props);
  if (!Number.isFinite(props.width + props.height) || props.width < 180 || props.height < 126)
    return <span role="status">Not enough room for the chart.</span>;
  return <Picture plot={props} model={model} />;
}
