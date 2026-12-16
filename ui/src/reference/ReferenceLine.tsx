import { useCustomChart } from '../chartContext/useCustomChart.js';
import { numberText } from '../primitives/amount.js';
import { captionFor } from './caption.js';
import { reference, type ReferenceLineProps } from './model.js';

/** A reference is one measured guide at its own address, never another observation. */
export function ReferenceLine(props: ReferenceLineProps) {
  const { viewId, axis, label, unit, width, height, screen } = props;
  const { data, at, scale, unavailable } = reference(props);
  const refs = useCustomChart({
    viewId, kind: 'custom', title: label, unavailable, actions: [],
    channels: data ? { [axis]: { field: 'reference', label, unit, domain: props.domain, scale } } : {},
    marks: data ? 1 : 0, omitted: data ? 0 : 1,
    details: data && { guide: data.guide, count: data.count, missing: data.missing },
  }, screen);
  if (!data) return <g role="img" aria-label={label + ' · ' + unavailable} pointerEvents="none" />;

  const horizontal = axis === 'y';
  const x = horizontal ? width - 7 : at;
  const y = horizontal ? at : 7;
  const { title, text, ...placement } = captionFor(props, at, data.value);
  const words = title + (data.missing ? ` · ${numberText(data.missing)} missing` : '');
  const halo = 'var(--vzf-surface, white)';
  return <g ref={refs?.root} data-vzf-reference={viewId} role="img" aria-roledescription="reference line" aria-label={words}
    pointerEvents="none" color="var(--vzf-ink, currentColor)">
    <title>{words}</title>
    <line data-vzf-reference-rule="" x1={horizontal ? 0 : at} x2={horizontal ? width : at}
      y1={horizontal ? at : 0} y2={horizontal ? at : height}
      stroke="currentColor" strokeWidth={1.5} strokeDasharray="5 4" />
    <text data-vzf-reference-label="" {...placement} dominantBaseline="middle" lengthAdjust="spacingAndGlyphs"
      fontSize={12} fontWeight={600} fill="currentColor" stroke={halo} strokeWidth={3}
      strokeLinejoin="round" paintOrder="stroke">{text}</text>
    <path data-vzf-reference-anchor="" ref={refs?.mark({ key: viewId, label, measure: data.value, plain: true })}
      transform={`translate(${x} ${y})`} d="M0 -5 5 0 0 5 -5 0Z" pointerEvents="all"
      fill="currentColor" stroke={halo} strokeWidth={1.5} />
  </g>;
}
