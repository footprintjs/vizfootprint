import type { ExampleProps } from '../cafe.ts';
import { Axis, BrushOverlay, linearScale, placeTicks, roundTicks, useCustomChart, useHorizontalBrush, useViewInteractions } from 'vizfootprint-ui';
import { orders } from '../cafe.ts';

const x = linearScale(0, 15, 16, 344);
const waits = orders.map(({ wait }) => wait).sort((a, b) => a - b);

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'waits');
  const range = view.getState().selections.find(({ viewId }) => viewId === 'waits')?.value as readonly [number, number] | null | undefined;
  const kept = range ? waits.filter((wait) => wait >= range[0] && wait <= range[1]) : waits;
  const { svgRef, brush, handlers } = useHorizontalBrush({
    plotLeft: 16, plotRight: 344, width: 360, field: 'wait',
    // a drag ends on real orders, never between them
    snap: (from, to) => {
      const inside = waits.filter((wait) => x(wait) >= from && x(wait) <= to);
      return inside.length ? [inside[0]!, inside.at(-1)!] : null;
    },
    onEmit: chart.onEmit,
  });
  useCustomChart({
    viewId: 'waits', kind: 'custom', title: 'Every wait',
    channels: { x: { field: 'wait', unit: 'minutes', domain: [0, 15] } },
    marks: waits.length, omitted: 0, details: { kept: kept.length },
  });
  return (
    <>
      <svg ref={svgRef} viewBox="0 0 360 110" role="group" aria-label="Every wait. Drag to pick a range" {...handlers} style={{ cursor: 'ew-resize', touchAction: 'pan-y' }}>
        <rect width={360} height={110} fill="transparent" />
        {waits.map((wait, i) => (
          <line key={i} x1={x(wait)} x2={x(wait)} y1={18} y2={74} stroke="#6747cb" strokeWidth={1.6} opacity={!range || (wait >= range[0] && wait <= range[1]) ? 0.75 : 0.12} />
        ))}
        <BrushOverlay brush={brush} y={12} height={68} />
        <Axis orient="bottom" at={82} range={[16, 344]} ticks={placeTicks(roundTicks(0, 15, 4), x)} />
      </svg>
      <p className="example-note">{range ? `${kept.length} orders waited ${range[0]} to ${range[1]} minutes` : 'Drag across the lines'}</p>
    </>
  );
}
