import type { ExampleProps } from '../cafe.ts';
import { Axis, linearScale, placeTicks, roundTicks, useCustomChart, useViewInteractions } from 'vizfootprint-ui';
import { colourOf, waitBoxes } from '../cafe.ts';

const x = linearScale(0, 15, 70, 344);

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'drinks');
  const picked = view.getState().selections.find(({ viewId }) => viewId === 'drinks')?.value;
  const drinks = waitBoxes(chart.keep);
  useCustomChart({
    viewId: 'drinks', kind: 'custom', title: 'Fastest, middle and slowest wait',
    channels: { x: { field: 'wait', unit: 'minutes', domain: [0, 15] }, y: { field: 'drink', domain: drinks.map(({ category }) => category) } },
    marks: drinks.length, omitted: 0,
  });
  return (
    <svg viewBox="0 0 360 210" role="group" aria-label="Fastest, middle and slowest wait of each drink">
      {drinks.map(({ category, whiskerLo, median, whiskerHi }, i) => {
        const pick = () => chart.onEmit({ rawValue: picked === category ? null : category, encoding: { kind: 'point', field: 'drink' } });
        return (
          <g
            key={category} transform={`translate(0 ${28 + i * 40})`} opacity={!picked || picked === category ? 1 : 0.25}
            role="button" tabIndex={0} aria-pressed={picked === category} aria-label={`${category}: ${whiskerLo} to ${whiskerHi} minutes, middle ${median}`}
            onClick={pick} onKeyDown={(event) => event.key === 'Enter' && pick()} style={{ cursor: 'pointer' }}
          >
            <rect x={0} y={-18} width={360} height={36} fill="transparent" />
            <text x={60} dy="0.35em" textAnchor="end" fontSize={13} fill="currentColor">{category}</text>
            <line x1={x(whiskerLo)} x2={x(whiskerHi)} stroke={colourOf(category)} strokeWidth={4} strokeLinecap="round" opacity={0.35} />
            <circle cx={x(whiskerLo)} r={5} fill={colourOf(category)} />
            <circle cx={x(whiskerHi)} r={5} fill={colourOf(category)} />
            <circle cx={x(median)} r={8} fill="#fff" stroke={colourOf(category)} strokeWidth={4} />
          </g>
        );
      })}
      <Axis orient="bottom" at={178} range={[70, 344]} ticks={placeTicks(roundTicks(0, 15, 4), x)} />
    </svg>
  );
}
