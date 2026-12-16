import { buildDashboard, vizAsTools } from 'vizfootprint';
import { createPointer, onScreen } from 'vizfootprint-ui/pointer';
import { rows, views } from './rows.ts';

const dashboard = buildDashboard({ data: { flights: { rows, key: 'id' } }, actors: { flown: { actor: 'user' } } });
const askThePerson = async (_words: string) => true;
/** Stands in for your own store: what your app knows, beside what the library keeps. */
export const store = new Map<string, { readonly who: string; readonly at: string; readonly log: string }>();
const viewer = { name: 'the signed-in person' };

// show
import { serializeLog } from 'vizfootprint/log';

const session = dashboard.createSession();
const tools = onScreen(vizAsTools(session, { as: 'agent' }), {
  pointer: createPointer(),
  views,
  ask: async ({ words }) =>
    (await askThePerson(words))
      ? { approval: { by: 'user' } }
      : { decline: { by: 'user' } },
});

await tools.call('viz.dispatch', {
  verb: 'select',
  viewId: 'flown',
  field: 'airport',
  value: 'Phoenix',
  intent: 'where America West flies most',
});

export const [step] = session.commits('path');
// step.value              'Phoenix'
// step.cause.requestedBy  'agent'
// step.cause.intent       'where America West flies most'
// step.approval.by        'user'

// Save the record with what only your app knows: who, and when.
store.set('case-42', {
  who: viewer.name,
  at: new Date().toISOString(),
  log: serializeLog(session.log.records),
});

// Open it again later, step by step.
export const later = dashboard.createSession();
await later.replay(store.get('case-42')!.log);
// end
