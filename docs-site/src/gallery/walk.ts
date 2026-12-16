/** A short walk through the orders, for the examples that tell one. */
import { vizAsTools } from 'vizfootprint';
import type { Cafe } from './cafe.ts';

type Session = Cafe['session'];
const pick = (session: Session, value: string, intent: string) =>
  session.dispatch({ verb: 'select', viewId: 'drinks', field: 'drink', value, cause: { requestedBy: 'user', computedBy: 'user', intent } });

export async function walk(session: Session) {
  if (session.commits('path').length) return;
  await pick(session, 'Tea', 'start with the quick one');
  session.bookmark('Tea is quick');
  await pick(session, 'Mocha', 'then the slow one');
  session.bookmark('Mocha keeps people waiting');
  session.seek(session.commits('path')[0]!.id); // a story opens on its first page
}

export async function write(session: Session) {
  if (session.commits('path').length) return;
  await pick(session, 'Tea', 'start with the quick one');
  await pick(session, 'Mocha', 'then the slow one');
  const agent = vizAsTools(session, { as: 'agent', notes: true });
  await agent.call('viz.note', { text: 'Half of the [teas](#s1) are ready within six minutes. Half of the [mochas](#s2) take more than nine.', intent: 'write the finding down' });
}
