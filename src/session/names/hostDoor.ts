/**
 * THE HOST DOOR'S VOUCH — a door inside the library that FIXED the rows of the
 * act it dispatches says so here, and the name rule then does not count those
 * rows as the act's choice (`./decide.ts` · `Taking.rows.fixedByHostDoor`).
 *
 * One door uses it: the dashboard join's `analyze()`
 * (`../columnHistory/join.ts`), which runs the join profile's analysis over
 * the table the profile adds — rows the host fixed, not the caller. Its act
 * is still recorded as it always was (an agent's), and the vouch is about rows
 * only: the act may take no name it could not take without it.
 *
 * Why nothing outside the library can forge it: the vouch is membership of one
 * action OBJECT in a module-private `WeakSet`. It is not a field, a string key
 * or a symbol on the action, so JSON, a tool argument, a `Symbol.for`, a
 * replayed log, a spread or a `structuredClone` copy carry nothing — a copy is
 * another object. The action is frozen when vouched, so the vouched object
 * cannot be edited afterwards, and the vouch is used once (`takeVouch` removes
 * it). This module is on no package entry (`package.json` `exports` names
 * only the barrels, and no barrel re-exports it), so no consumer of the
 * package imports it.
 */

const vouched = new WeakSet<object>();

/** Freeze `action` and vouch that the door dispatching it fixed its rows. Library doors only. */
export function vouchRowsFixed<T extends object>(action: T): Readonly<T> {
  const frozen = Object.freeze(action);
  vouched.add(frozen);
  return frozen;
}

/** Was THIS object vouched for, and not yet used? Using it spends it. */
export function takeVouch(action: object): boolean {
  return vouched.delete(action);
}
