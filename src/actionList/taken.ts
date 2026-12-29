/** ONE PLACE FOR EACH SESSION in a list. A second one under the same names would take the actions of the first. */
import type { InteractionSession } from '../session/index.js';
import type { ActionList } from './types.js';

const taken = new WeakMap<ActionList, Map<string, InteractionSession>>();

/** Takes these names in the list for this session. Gives back the way to free them again. */
export function takePlace(list: ActionList, session: InteractionSession, names: readonly string[]): () => void {
  const places = taken.get(list) ?? new Map<string, InteractionSession>();
  if ([...places.values()].includes(session)) throw new Error('This session is in this list already. Join it once.');
  const used = names.find((name) => places.has(name));
  if (used !== undefined) throw new Error(`Another session stands in this list under "${used}". Give each one a namespace of its own.`);
  for (const name of names) places.set(name, session);
  taken.set(list, places);
  return () => names.forEach((name) => places.delete(name));
}
