import { useState } from 'react';
import { Axis, linearScale, placeTicks, roundTicks, useCustomChart } from 'vizfootprint/ui';

export default function Example() {
  const [longest, change] = useState(14);
  // A scale turns a number into a place. The axis draws it, with round steps.
  const x = linearScale(7, 18, 44, 346);
  const y = linearScale(0, longest, 168, 16);
  useCustomChart({
    viewId: 'axes', kind: 'custom', title: 'A plot, ready for marks',
    channels: { x: { field: 'hour', domain: [7, 18] }, y: { field: 'wait', unit: 'minutes', domain: [0, longest] } },
    marks: 0, omitted: 0,
  });
  return (
    <>
      <svg viewBox="0 0 360 200" role="img" aria-label={`An empty plot, with waits up to ${longest} minutes`}>
        <Axis orient="bottom" at={168} range={[44, 346]} ticks={placeTicks(roundTicks(7, 18, 6), x)} />
        <Axis orient="left" at={44} range={[168, 16]} ticks={placeTicks(roundTicks(0, longest, 5), y)} />
      </svg>
      <label className="example-control">
        Longest wait
        <input type="range" min={3} max={90} value={longest} onChange={(event) => change(Number(event.target.value))} />
      </label>
    </>
  );
}
