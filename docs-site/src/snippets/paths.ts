import { buildDashboard } from 'vizfootprint';
import { rows } from './rows.ts';

const session = buildDashboard({ data: { flights: { rows, key: 'id' } }, defaultTable: 'flights', actors: { flown: { actor: 'user', label: 'Number of flights' }, share: { actor: 'user', label: 'Share delayed' } } }).createSession();

// show
const pick = (airport: string, intent: string) =>
  session.dispatch({
    verb: 'select',
    viewId: 'flown',
    field: 'airport',
    value: airport,
    cause: { requestedBy: 'user', computedBy: 'user', intent },
  });

await pick('Phoenix', 'start with Phoenix'); // s1
await pick('Seattle', 'look at Seattle'); // s2
session.seek('s1');
await pick('San Diego', 'San Diego instead'); // a second path

export const names = session.paths().map(({ name }) => name);
// ['main', 'san-diego-instead']

export const sides = await session.compare('main', 'san-diego-instead');
// sides.a and sides.b: what each path keeps
// end
