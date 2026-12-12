import React, { useState } from 'react';

export function ChartReview({ turn, latest, port }) {
  const [status, say] = useState('');
  if (status || !latest) return <div className="context">{status || 'Previous proposal · expired'}</div>;
  const { action, id, title } = turn.proposal;
  const adding = action === 'add';
  async function decide(yes) {
    const held = port.prepare(adding ? 'add_chart' : 'remove_chart', adding ? { goal: 'compare', id } : { id });
    if (held.status !== 'ready' || held.result.title !== title || held.result.action !== action) {
      say('The view changed. Ask for a fresh comparison.');
      return;
    }
    const result = yes ? await held.approve() : held.decline();
    say(result.status === 'applied' ? (adding ? 'Chart added' : 'Chart removed') :
      result.status === 'declined' ? 'Declined · dashboard unchanged' : 'Could not confirm the change.');
  }
  return <div className="chart-review"><strong>{title}</strong>
    <div><button onClick={() => decide(true)}>{adding ? 'Add chart' : 'Remove chart'}</button>
      <button onClick={() => decide(false)}>Decline</button></div>
  </div>;
}
