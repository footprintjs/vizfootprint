/**
 * THE HOST DOOR'S VOUCH — a door inside the library that FIXED the rows of the
 * act it dispatches says so here, and the name rule then does not count the
 * TABLE the act names as the act's choice (`./decide.ts` ·
 * `Taking.rows.fixedByHostDoor`).
 *
 * One door uses it: the dashboard join's `analyze()`
 * (`../columnHistory/join.ts`), which runs the join profile's analysis over
 * the table the profile adds — rows the host fixed, not the caller. Its act
 * is still recorded as it always was (an agent's), and the vouch is about the
 * table only: rows handed to the run (`input`) are refused on a vouched act as
 * on any other, and the act may take no name it could not take without it.
 *
 * What carries it, and what does not: the vouch is membership of one action
 * OBJECT in a module-private `WeakSet`. It is not a field, a string key or a
 * symbol on the action, so JSON, a tool argument, a `Symbol.for`, a replayed
 * log, a spread or a `structuredClone` copy carry nothing — a copy is another
 * object. It is used once (`takeVouch` removes it). The freeze is shallow,
 * and that is enough: the one thing the vouch covers is the table, a string
 * on the frozen object; `def` and every name are judged at dispatch as they
 * stand then, and `input` is refused.
 *
 * What it is NOT: a secret. This module is on no package entry
 * (`package.json` `exports` names only the barrels, and no barrel re-exports
 * it), so an agent, a tool call and a consumer importing the package's
 * entries cannot reach it. A host that imports this file by its path can
 * vouch — and a host can already state any actor on any act, so the vouch
 * hands it nothing it did not have.
 */

const vouched = new WeakSet<object>();

/** Freeze `action` and vouch that the door dispatching it fixed the table it names. Library doors only. */
export function vouchRowsFixed<T extends object>(action: T): Readonly<T> {
  const frozen = Object.freeze(action);
  vouched.add(frozen);
  return frozen;
}

/** Was THIS object vouched for, and not yet used? Using it spends it. */
export function takeVouch(action: object): boolean {
  return vouched.delete(action);
}
