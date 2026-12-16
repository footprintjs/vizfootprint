import { countBy, type ExampleProps } from '../cafe.ts';
import { TimeTravelBar, VizBar, useTimeTravel, useViewInteractions } from 'vizfootprint-ui';

export default function Example({ view }: ExampleProps) {
  const time = useTimeTravel(view);
  const chart = useViewInteractions(view, 'drinks');
  return (
    <>
      <VizBar
        viewId="drinks" field="drink" height={210} ariaLabel="Orders by drink"
        data={countBy('drink', chart.keep)}
        selection={chart.selection} onEmit={chart.onEmit}
      />
      <TimeTravelBar {...time} />
    </>
  );
}
