import { familyOf, isClearAll } from '../branches/fold.js';
import type { CommitRecord } from '../log/index.js';
import { RESERVED_PROBE_FIELDS } from '../session/namespaces.js';
import type { Dashboard } from './dashboard.js';
import { chartNotHere, nameKept } from './unknown.js';

/**
 * WHY NO SESSION COUNTS THIS PICK OR CLEAR, in the sentence that says so. It then takes no pick away and leaves none, as in the
 * live fold (`../session/runtime/navigation/fold.ts`). Nothing for one that counts, a clear of every pick among them, and nothing for
 * any other step: those fold whether or not the definition has their chart.
 */
export function leftOut(commit: CommitRecord, dashboard: Dashboard): string | undefined {
  if (familyOf(commit) !== 'interaction' || isClearAll(commit)) return undefined;
  if (!dashboard.holds(commit.viewId)) return chartNotHere(commit.viewId);
  return RESERVED_PROBE_FIELDS.has(commit.field) ? nameKept(commit.field) : undefined;
}
