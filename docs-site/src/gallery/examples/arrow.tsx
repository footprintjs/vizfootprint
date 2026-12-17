import { useMemo } from 'react';
import { countBy, type ExampleProps } from '../cafe.ts';
import { vizAsTools } from 'vizfootprint';
import { VizBar, createViewLocators, useViewInteractions } from 'vizfootprint/ui';
import { createPointer, onScreen } from 'vizfootprint/ui/pointer';

export default function Example({ view, session }: ExampleProps) {
  const chart = useViewInteractions(view, 'drinks');
  const { locators, tools } = useMemo(() => {
    const locators = createViewLocators(['drinks']);
    const tools = onScreen(vizAsTools(session, { as: 'agent' }), {
      pointer: createPointer(),
      views: (viewId) => {
        const locate = locators.get(viewId);
        return locate && { locate, element: '#arrow-chart', shows: { x: 'drink' }, bands: ['x'] };
      },
    });
    return { locators, tools };
  }, [session]);

  const show = async (value: string) => {
    await tools.call('viz.dispatch', { verb: 'select', viewId: 'drinks', field: 'drink', value, intent: `look at ${value}` });
    await view.refresh();
  };
  return (
    <>
      <div id="arrow-chart">
        <VizBar
          viewId="drinks" field="drink" height={210} ariaLabel="Orders by drink"
          locate={locators.get('drinks')}
          data={countBy('drink', chart.keep)}
          selection={chart.selection} onEmit={chart.onEmit}
        />
      </div>
      <button type="button" className="vzf-btn" onClick={() => void show('Mocha')}>Agent, show me Mocha</button>{' '}
      <button type="button" className="vzf-btn" onClick={() => void show('Tea')}>Now Tea</button>
    </>
  );
}
