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
import { isEarlierRevision, revisionSentence } from '../../earlier/index.js';

type StoredRevision = { readonly dashboardRevision?: unknown } | undefined;

function storedRevisionSentence(owner: 'checkpoint' | 'pointer', record: StoredRevision): string | undefined {
  const revision = record?.dashboardRevision;
  return isEarlierRevision(revision) ? revisionSentence(owner, revision) : undefined;
}

export const earlierCheckpointRevision = (body: StoredRevision): string | undefined => storedRevisionSentence('checkpoint', body);
export const earlierPointerRevision = (pointer: StoredRevision): string | undefined => storedRevisionSentence('pointer', pointer);
