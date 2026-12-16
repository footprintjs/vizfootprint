import type { ExampleProps } from '../cafe.ts';
import { ChartFrame, VizBar, VizFrame, VizLine, useViewInteractions } from 'vizfootprint-ui';
import { byHour } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  // a pick in the drinks reaches both layers
  const { keep } = useViewInteractions(view, 'days');
  const hours = byHour(keep);
  return (
    <div style={{ display: 'grid', height: 280 }}>
      <ChartFrame>
        {(size) => (
          <VizFrame
            {...size}
            viewId="rush"
            ariaLabel="Orders and the mean wait, by hour"
            guide="per-layer"
            domain={{ categories: hours.map(({ hour }) => hour) }}
            x={{ scale: 'categorical', label: 'Hour' }}
            words="Two scales: orders on the left, minutes on the right."
            layers={[
              {
                layerId: 'orders', kind: 'bar', ownY: true, yChannel: { field: 'orders' },
                render: (box) => <VizBar {...box} viewId="orders" field="hour" data={hours.map(({ hour, count }) => ({ category: hour, count }))} />,
              },
              {
                layerId: 'wait', kind: 'line', ownY: true, yChannel: { field: 'wait', unit: 'minutes' },
                render: (box) => <VizLine {...box} viewId="wait" valueField="wait" dateField="hour" data={hours.flatMap(({ hour, wait }) => (wait === null ? [] : [{ category: hour, value: wait }]))} />,
              },
            ]}
          />
        )}
      </ChartFrame>
    </div>
  );
}
