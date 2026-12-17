import { useEffect } from 'react';
import { waitBoxes, type ExampleProps } from '../cafe.ts';
import { write } from '../walk.ts';
import { ProseText, VizBoxPlot, useSessionView, useViewInteractions } from 'vizfootprint/ui';

export default function Example({ view, session }: ExampleProps) {
  useEffect(() => void write(session).then(() => view.refresh()), [session, view]);
  const { notebook = [], cursor } = useSessionView(view);
  const chart = useViewInteractions(view, 'drinks');
  return (
    <>
      {notebook.flatMap(({ words }) => words).map(({ slot, text, refs }) => (
        <p key={slot + text}>
          {/* A linked phrase opens the chart at the step it came from. */}
          <ProseText text={text} refs={refs} cursor={cursor} onSeek={(step) => view.seek(step)} />
        </p>
      ))}
      <VizBoxPlot viewId="drinks" xField="drink" yField="wait" height={220} ariaLabel="Wait by drink, in minutes" data={waitBoxes(chart.keep)} selection={chart.selection} onEmit={chart.onEmit} />
    </>
  );
}
