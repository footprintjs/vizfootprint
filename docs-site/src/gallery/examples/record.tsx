import { useEffect } from 'react';
import { countBy, type ExampleProps } from '../cafe.ts';
import { TimeTravelBar, VizBar, useSessionView, useTimeTravel, useViewInteractions } from 'vizfootprint-ui';

export default function Example({ view, session }: ExampleProps) {
  useEffect(() => void firstSteps(session).then(() => view.refresh()), [session, view]);
  const time = useTimeTravel(view);
  const chart = useViewInteractions(view, 'drinks');
  const { commits, cursor } = useSessionView(view);
  return (
    <>
      <VizBar
        viewId="drinks" field="drink" height={170} ariaLabel="Orders by drink"
        data={countBy('drink', chart.keep)}
        selection={chart.selection} onEmit={chart.onEmit}
      />
      <TimeTravelBar {...time} />
      <div className="record" tabIndex={0} role="group" aria-label="Every step, newest first">
        <table>
          <thead><tr><th>Step</th><th>Who</th><th>What</th><th>Reason given</th></tr></thead>
          <tbody>
            {[...commits].reverse().map(({ id, actor, field, value, intent }) => (
              <tr key={id} aria-current={id === cursor ? 'step' : undefined}>
                <td>{id}</td>
                <td data-who={actor}>{actor === 'agent' ? 'Agent' : 'Person'}</td>
                <td>{value === null ? 'cleared' : `${field} = ${String(value)}`}</td>
                <td>{intent || 'none'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

async function firstSteps(session: ExampleProps['session']) {
  if (session.commits('path').length) return;
  const pick = (who: 'user' | 'agent', value: string, intent: string) =>
    session.dispatch({ verb: 'select', viewId: 'drinks', field: 'drink', value,
      cause: { requestedBy: who, computedBy: who, intent } });
  await pick('user', 'Tea', 'start with tea');
  await pick('agent', 'Mocha', 'mocha waits longest');
}
