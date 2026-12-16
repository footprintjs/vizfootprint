import type { ExampleProps } from '../cafe.ts';
import { Axis, linearScale, placeTicks, roundTicks, useCustomChart, useViewInteractions } from 'vizfootprint-ui';
import { colourOf, orders } from '../cafe.ts';

const x = linearScale(6, 18, 44, 346);
const y = linearScale(0, 15, 168, 16);

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'drinks');
  const picked = view.getState().selections.find(({ viewId }) => viewId === 'drinks')?.value;
  const rows = orders.filter(chart.keep);
  useCustomChart({
    viewId: 'drinks', kind: 'custom', title: 'Wait by hour of the day',
    channels: { x: { field: 'hour', domain: [6, 18] }, y: { field: 'wait', unit: 'minutes', domain: [0, 15] }, color: { field: 'drink' } },
    marks: rows.length, omitted: 0,
  });
  return (
    <svg viewBox="0 0 360 200" role="group" aria-label="Wait by hour of the day">
      <Axis orient="bottom" at={168} range={[44, 346]} ticks={placeTicks(roundTicks(6, 18, 6), x)} />
      <Axis orient="left" at={44} range={[168, 16]} ticks={placeTicks(roundTicks(0, 15, 4), y)} />
      {rows.map(({ id, hour, wait, drink }) => (
        <circle
          key={id} cx={x(hour)} cy={y(wait)} r={4.5} fill={colourOf(drink)}
          opacity={!picked || picked === drink ? 0.85 : 0.12} style={{ cursor: 'pointer' }}
          onClick={() => chart.onEmit({ rawValue: picked === drink ? null : drink, encoding: { kind: 'point', field: 'drink' } })}
        >
          <title>{`${drink}, ${wait} minutes`}</title>
        </circle>
      ))}
    </svg>
  );
}
