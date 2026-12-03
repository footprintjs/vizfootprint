/**
 * A STORED REVISION WRITTEN BY 3.x — refused in words, never compared.
 *
 * A checkpoint body names the dashboard it was taken on (`dashboardRevision`),
 * and a host's path-origin pointer names it again. Version 3 of this library
 * wrote that revision as `r-<8 hex>`, a 32-bit check; this version writes the
 * definition's SHA-256 content name (`../../def/revision.ts`). The two forms
 * are never compared: an equal pair would prove nothing and an unequal pair
 * would say "another dashboard" where the truth is "named by another rule".
 * So each door that reads a stored revision asks here first, and refuses a
 * 3.x revision with a sentence that says so and says what the caller can do.
 */
import { isEarlierRevision } from '../../def/revision.js';

/** The ways forward every door that restores a history can offer: each is true at the ordered, column and join doors alike. */
const WAYS =
  'Restore it with 3.x, or start a new history with the door you opened this one with (`openOrderedHistory`, `openColumnHistory`, ' +
  "or `openDashboardJoin` in mode 'create-source'). The commits in the checkpoint's `log` are still read: `session.replay` replays them into a fresh session.";

/** The sentence for a checkpoint body whose `dashboardRevision` was written by 3.x (printed whole: eight hex digits), or `undefined` for any other body. */
export function earlierCheckpointRevision(body: { readonly dashboardRevision?: unknown } | undefined): string | undefined {
  const revision = body?.dashboardRevision;
  if (!isEarlierRevision(revision)) return undefined;
  return `This checkpoint names its dashboard by the revision "${revision}", which an earlier version of this library (3.x) wrote. ` +
    'This version never compares such a revision with a dashboard\'s, so it cannot tell whether the checkpoint was taken on this dashboard, ' +
    `and nothing was restored. ${WAYS}`;
}

/** The sentence for a path-origin pointer whose `dashboardRevision` was written by 3.x, or `undefined` for any other pointer. */
export function earlierPointerRevision(pointer: { readonly dashboardRevision?: unknown } | undefined): string | undefined {
  const revision = pointer?.dashboardRevision;
  if (!isEarlierRevision(revision)) return undefined;
  return `The path-origin pointer names its dashboard by the revision "${revision}", which an earlier version of this library (3.x) wrote. ` +
    'This version never compares such a revision with the checkpoint\'s, so nothing was restored. ' +
    'Store the pointer again whenever you store a checkpoint this version took, from that history: its `lineage` and its `session.revision`.';
}
