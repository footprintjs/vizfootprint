/**
 * BR-1 — deterministic branch-name slugs.
 *
 * Auto-created refs (branch-on-act while detached) and derived legacy-lane
 * names both slug from the SAME source, in the same priority order, so live
 * sessions and `deriveBranches` produce consistent vocabulary:
 *   1. the commit's `cause.intent` (the human-facing "why"),
 *   2. else what the act did: `clear-field` (`clear-all` for a clear of several
 *      selections), `exclude-field` for a selection that leaves its values out,
 *      `field-value` when the value is a scalar, and the field alone for the rest,
 *   3. else the literal `'path'`.
 * Slugs are pure lowercase kebab (deterministic; inert data, R12 — never
 * parsed back). Uniqueness is a counter suffix: `name`, `name-2`, `name-3`…
 */

import { CLEAR_ALL_FIELD } from '../log/clears.js';
import type { CommitRecord } from '../log/index.js';

/** Lowercase kebab: first 4 words, capped at 32 chars, never a trailing dash. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 0)
    .slice(0, 4)
    .join('-')
    .slice(0, 32)
    .replace(/-+$/, '');
}

/** What an act with no stated reason did. A clear and a "leave out" say so: the field alone reads as a selection of it. */
function actWords({ field, value }: CommitRecord): string {
  if (value === null) return `clear ${field === CLEAR_ALL_FIELD ? 'all' : field}`;
  if (typeof value === 'object' && (value as { readonly exclude?: unknown }).exclude === true) return `exclude ${field}`;
  const scalar = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
  return scalar ? `${field} ${String(value)}` : field;
}

/** The deterministic base name for a ref born at `record` (see file header). */
export function slugForCommit(record: CommitRecord): string {
  const fromIntent = record.cause.intent === undefined ? '' : slugify(record.cause.intent);
  if (fromIntent !== '') return fromIntent;
  const fromAct = slugify(actWords(record));
  return fromAct === '' ? 'path' : fromAct;
}

/** `base` if free, else the first free `base-2`, `base-3`, … (deterministic). */
export function uniqueSlug(base: string, taken: (name: string) => boolean): string {
  if (!taken(base)) return base;
  let n = 2;
  while (taken(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
