import type { PlanRecipe } from '../../../branches/index.js';
import type { AdoptStep, BringOverResult } from '../../types.js';

/**
 * WHERE A YES TO ADOPT A PATH ENDS (`./adopt.ts`).
 *
 * Its approver was shown the steps in their order, and a later one can rest on an earlier one. So what lands is always the
 * first of them, up to one that stays behind, for whatever reason, or that is here only in part. The rest is not sent.
 */

/** What became of a step that was sent. One that landed its commit and then threw has only that to say. */
export type Landing = BringOverResult | { readonly ok: true; readonly commit: { readonly id: string } };

/**
 * Whether all of a step that landed is here. A calculation can land its commit and not the column or the table that it
 * makes (`AnalysisCommit.gap`): the engine could not write it, say. One that threw after its commit has not said.
 */
export function hereInWhole(recipe: PlanRecipe, landed: Extract<Landing, { ok: true }>): boolean {
  return recipe.apply !== 'analysis' || ('result' in landed && landed.result.ok && landed.result.analysis?.gap === undefined);
}

/** Why the step after `last` is not sent, or undefined where all of `last` is here. */
export function yesEndsAfter(path: string, last: AdoptStep | undefined, whole: boolean): string | undefined {
  if (last === undefined || (last.landedAs !== undefined && whole)) return undefined;
  const what = last.landedAs === undefined ? 'did not land here' : 'landed here, but not all that it makes is known to be here';
  return `step ${last.commitId} of path "${path}" ${what}, and a later step can rest on it — with an approval the adopt stops there, and the rest of the path was not adopted`;
}
