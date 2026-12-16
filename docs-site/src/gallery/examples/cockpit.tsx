import type { ExampleProps } from '../cafe.ts';
import { SelectionChips, TimeTravelBar, VizBar, VizCockpit, VizLine, useSessionView, useTimeTravel, useViewInteractions } from 'vizfootprint-ui';
import { countBy, waitByDay } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const { selections, layout } = useSessionView(view);
  const time = useTimeTravel(view);
  const drinks = useViewInteractions(view, 'drinks');
  const days = useViewInteractions(view, 'days');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 520 }}>
      <VizCockpit
        top={<SelectionChips selections={selections} onClear={(viewId) => void view.clear(viewId)} />}
        layout={layout}
        onLayoutChange={(change) => void view.setLayout(change)}
        charts={[
          { id: 'drinks', label: 'Orders by drink', render: ({ width, height }) => (
            <VizBar viewId="drinks" field="drink" width={width} height={height} ariaLabel="Orders by drink" data={countBy('drink', drinks.keep)} selection={drinks.selection} onEmit={drinks.onEmit} />
          ) },
          { id: 'days', label: 'Wait by day', render: ({ width, height }) => (
            <VizLine viewId="days" encoding={{ x: 'day', y: 'wait' }} width={width} height={height} ariaLabel="Mean wait by day, in minutes" data={waitByDay(days.keep)} selection={days.selection} onEmit={days.onEmit} />
          ) },
        ]}
        status={<TimeTravelBar {...time} />}
      />
    </div>
  );
}
