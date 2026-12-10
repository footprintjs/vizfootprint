/**
 * THE PANELS' DOOR TO THE COLUMN CONDITION. The rule is the core's, one owner:
 * `vizfootprint/session` · `conditionEmission` (with `conditionsFor`,
 * `conditionWords`, `CONDITION_WORDS` and `conditionColumnName`), so an agent's
 * tool or any headless host reads the same rule without loading screen code.
 *
 * This file holds no rule of its own. It names the core's functions, the same
 * function objects, so `<ColumnFilter>` takes them through its feature's door
 * (a component imports no value from a library door, `../layers.test.ts` rule 2)
 * and the package's root door goes on handing a host the names it always did.
 */
export { CONDITION_WORDS, conditionColumnName, conditionEmission, conditionsFor, conditionWords } from 'vizfootprint/session';
export type { AskedCondition, ConditionAnswer, ConditionColumn, ConditionOperator } from 'vizfootprint/session';
