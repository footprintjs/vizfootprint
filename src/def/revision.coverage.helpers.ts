/**
 * THE 3.x REVISION, made the 3.x way, for tests only: `r-` and FNV-1a over the
 * def's `stableJson`, exactly what `src/def/revision.ts · defRevision` returned
 * in 3.2.0 (the tag's `revision.ts` returned `REVISION_PREFIX` `'r-'` and
 * `fnv1a(stableJson(def))`; both functions are still in the tree, unchanged
 * but for comments). Used to build
 * 3.x checkpoints, pointers and answers by hand, and to compare a 3.x
 * byte-identity fixture with this head while saying the one thing that moved.
 */
import { fnv1a } from '../source/hash.js';
import { stableJson } from '../source/stableJson.js';
import { defRevision } from './revision.js';
import type { DashboardDef } from './types.js';

/** The revision 3.x gave this def. */
export const revision3x = (def: DashboardDef): string => `r-${fnv1a(stableJson(def))}`;

/**
 * The value with every string equal to this head's revision of `def` replaced
 * by the revision 3.x gave it, and nothing else: so a reply served now can be
 * compared byte for byte with what 3.x served for the same scenario.
 */
export function withRevision3x<T>(value: T, def: DashboardDef): T {
  const now = defRevision(def);
  const then = revision3x(def);
  return JSON.parse(JSON.stringify(value, (_key, v: unknown) => (v === now ? then : v))) as T;
}
