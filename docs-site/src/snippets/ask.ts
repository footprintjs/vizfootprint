import { vizAsTools } from 'vizfootprint';
import { createPointer, onScreen } from 'vizfootprint-ui/pointer';
import { session } from './connect.ts';
import { views } from './rows.ts';

/** Stands in for the Yes and No buttons of your page. */
export const person = { says: true };
const askThePerson = async (_words: string) => person.says;

const agent = vizAsTools(session, { as: 'agent' });
const pointer = createPointer();

// show
export const tools = onScreen(agent, {
  pointer,
  views,
  ask: async ({ words }) =>
    (await askThePerson(words))
      ? { approval: { by: 'user' } }
      : { decline: { by: 'user' } },
});
// end
