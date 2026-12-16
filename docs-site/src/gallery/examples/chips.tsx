import { countBy, type ExampleProps } from '../cafe.ts';
import { SelectionChips, VizBar, useSessionView, useViewInteractions } from 'vizfootprint-ui';

export default function Example({ view }: ExampleProps) {
  const { selections } = useSessionView(view);
  const chart = useViewInteractions(view, 'drinks');
  return (
    <>
      <SelectionChips
        strip={{}}
        selections={selections}
        labels={{ drinks: 'Orders by drink' }}
        onClear={(viewId) => void view.clear(viewId)}
        onSetPolarity={(viewId, exclude) => void view.setPolarity(viewId, exclude)}
      />
      <VizBar
        viewId="drinks" field="drink" height={210} ariaLabel="Orders by drink"
        data={countBy('drink', chart.keep)}
        selection={chart.selection} onEmit={chart.onEmit}
      />
    </>
  );
}
